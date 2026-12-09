/**
 * HTTP bridge to LOCAL model orchestrators — Hermes Agent and OpenClaw.
 *
 * Why this file exists: the dashboard lets a user pick "Hermes Agent" or
 * "OpenClaw" as a provider (src/components/ModelManager.tsx) and the router
 * even lists them in LOCAL_MODELS — but nothing ever talked to them. Picking
 * either one returned 400 "must be called directly, not via the router", so
 * the feature was UI-only: it looked configured and did nothing.
 *
 * Why they are not routed like cloud providers (a boundary we keep): the
 * router picks a cloud model by task complexity and cost. Local orchestrators
 * are agents, not completion endpoints — they hold their own tools, memory,
 * and session state. Folding them into the cost-based chooser would be wrong
 * if it were easy. So this module exposes the same ProviderClient shape (so it
 * drops into shared call sites) but is invoked explicitly, never auto-picked.
 *
 * Transport: both speak an OpenAI-compatible POST /v1/chat/completions in their
 * default configuration, which is the lowest-friction contract to target. If a
 * deployment exposes a different one, set HERMES_AGENT_PATH / OPENCLAW_PATH —
 * nothing here assumes the path is fixed.
 */

import type {
  CompletionRequest,
  CompletionResponse,
  ProviderClient,
} from './providers';

/** Which local orchestrator we are talking to. */
export type LocalProvider = 'Hermes Agent' | 'OpenClaw';

/**
 * Per-provider connection settings, all overridable via env so nothing is
 * hardwired to a developer's machine. Defaults target a same-host install.
 */
interface LocalEndpoint {
  /** Env var holding the base URL, e.g. `http://127.0.0.1:3030`. */
  baseUrlEnv: string;
  /** Fallback base URL when the env var is absent. */
  defaultBaseUrl: string;
  /** Env var overriding the completion path. */
  pathEnv: string;
  /** Default completion path. */
  defaultPath: string;
  /** Model id reported back so callers can tell which one ran. */
  modelId: string;
}

const ENDPOINTS: Record<LocalProvider, LocalEndpoint> = {
  'Hermes Agent': {
    baseUrlEnv: 'HERMES_AGENT_URL',
    defaultBaseUrl: 'http://127.0.0.1:3030',
    pathEnv: 'HERMES_AGENT_PATH',
    defaultPath: '/v1/chat/completions',
    modelId: 'hermes-local',
  },
  OpenClaw: {
    baseUrlEnv: 'OPENCLAW_URL',
    defaultBaseUrl: 'http://127.0.0.1:3031',
    pathEnv: 'OPENCLAW_PATH',
    defaultPath: '/v1/chat/completions',
    modelId: 'openclaw-local',
  },
};

/**
 * Hard ceiling on one completion call. Local models can be slow on CPU, but an
 * unbounded await on a socket that will never answer is worse than a clear
 * timeout: the caller gets a definite error instead of a request that hangs
 * until the process dies.
 */
const DEFAULT_TIMEOUT_MS = 120_000;

/** Ceiling for the liveness probe, which must be far quicker. */
const PROBE_TIMEOUT_MS = 5_000;

function resolve(endpoint: LocalEndpoint): { base: string; path: string } {
  const base = (
    process.env[endpoint.baseUrlEnv] ?? endpoint.defaultBaseUrl
  ).replace(/\/+$/, '');
  const path = process.env[endpoint.pathEnv] ?? endpoint.defaultPath;
  return { base, path };
}

/**
 * The endpoint is unreachable or did not answer in the expected shape.
 *
 * Deliberately distinct from a completion failure so callers can tell "not
 * running" from "running but the request failed".
 */
export class LocalBridgeError extends Error {
  constructor(
    message: string,
    readonly provider: LocalProvider,
    readonly cause?: unknown
  ) {
    super(message);
    this.name = 'LocalBridgeError';
  }
}

/**
 * Call a local orchestrator exactly once and return its completion.
 *
 * Errors are raised rather than swallowed on purpose: an unreachable endpoint
 * throws LocalBridgeError instead of returning an empty CompletionResponse.
 * The silent-empty option is the dangerous one: an agent that believes Hermes
 * answered would act on nothing. Fail loud.
 */
export class LocalOrchestratorClient implements ProviderClient {
  constructor(
    private readonly provider: LocalProvider,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS
  ) {}

  async complete(req: CompletionRequest): Promise<CompletionResponse> {
    const { base, path } = resolve(ENDPOINTS[this.provider]);
    const started = Date.now();

    // OpenAI-shaped body. `messages` rather than `prompt` because that is what
    // both orchestrators accept; system folds in as a leading system message
    // instead of a separate field, so one shape serves both without branching.
    const body = {
      model: ENDPOINTS[this.provider].modelId,
      messages: [
        ...(req.system ? [{ role: 'system', content: req.system }] : []),
        { role: 'user', content: req.prompt },
      ],
      ...(req.temperature !== undefined
        ? { temperature: req.temperature }
        : {}),
      ...(req.maxTokens !== undefined ? { max_tokens: req.maxTokens } : {}),
    };

    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      // fetch only throws on network failure or abort. Both mean "no answer",
      // so both surface as a bridge error rather than being absorbed.
      const why = err instanceof Error ? err.message : String(err);
      throw new LocalBridgeError(
        `${this.provider} unreachable at ${base}${path}: ${why}`,
        this.provider,
        err
      );
    }

    if (!res.ok) {
      // Report the status but never echo the whole upstream body: a local
      // service's error page can be large and carry unrelated local detail.
      throw new LocalBridgeError(
        `${this.provider} returned HTTP ${res.status} for ${path}`,
        this.provider
      );
    }

    const latencyMs = Date.now() - started;
    return toCompletionResponse(await res.json(), this.provider, latencyMs);
  }
}

/**
 * Normalise an OpenAI-shaped reply into our CompletionResponse.
 *
 * Tolerant on the way in (several field spellings) and strict on the way out:
 * if there is no text at all we throw rather than return an empty string,
 * because an empty completion that "succeeded" is indistinguishable from a
 * real answer further downstream.
 */
function toCompletionResponse(
  payload: unknown,
  provider: LocalProvider,
  latencyMs: number
): CompletionResponse {
  const p = payload as {
    choices?: { message?: { content?: string }; text?: string }[];
    model?: string;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };

  const raw = p.choices?.[0]?.message?.content ?? p.choices?.[0]?.text;
  if (typeof raw !== 'string' || raw.length === 0) {
    throw new LocalBridgeError(
      `${provider} replied without any completion text`,
      provider
    );
  }

  return {
    text: raw,
    model: p.model ?? ENDPOINTS[provider].modelId,
    provider,
    usage: p.usage
      ? {
          promptTokens: p.usage.prompt_tokens,
          completionTokens: p.usage.completion_tokens,
          totalTokens: p.usage.total_tokens,
        }
      : undefined,
    latencyMs,
  };
}

/**
 * Cheap liveness check — is the orchestrator actually up?
 *
 * Used by the settings UI so "Hermes Agent" can show a real connected /
 * not-connected state instead of trusting that a saved URL is alive. Only
 * confirms reachability and that it speaks HTTP; it does not validate
 * credentials or model availability, so a green result means "answering",
 * not "fully working".
 */
export async function probeLocalProvider(
  provider: LocalProvider
): Promise<{ reachable: boolean; baseUrl: string; detail: string }> {
  const { base } = resolve(ENDPOINTS[provider]);
  try {
    const res = await fetch(base, {
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return {
      reachable: res.status < 500,
      baseUrl: base,
      detail: `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      reachable: false,
      baseUrl: base,
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Guard for call sites that only want to handle known local providers. */
export function isLocalProvider(value: string): value is LocalProvider {
  return value === 'Hermes Agent' || value === 'OpenClaw';
}

/**
 * Factory matching createProviderClient's shape, so the two can be swapped at
 * a call site without changing anything downstream.
 */
export function createLocalProviderClient(
  provider: LocalProvider
): ProviderClient {
  return new LocalOrchestratorClient(provider);
}
