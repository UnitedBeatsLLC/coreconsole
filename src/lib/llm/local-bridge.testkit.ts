import { vi } from 'vitest';

/**
 * Shared stubs for the local-bridge suites.
 *
 * Kept in a separate module rather than repeated per file: a hand-rolled
 * `Response` cast is exactly the kind of thing that silently drifts and makes a
 * suite pass against a shape the code no longer accepts. One definition, three
 * suites.
 */

type FetchMock = ReturnType<typeof vi.fn>;

/** Stub global fetch with a purpose-built implementation. */
export function mockFetch(
  impl: (url: string, init?: RequestInit) => unknown
): FetchMock {
  // SAFETY: `vi.fn()` types its return as a callable taking `any[]`, while
  // `FetchMock` is what the production code under test actually receives
  // (`fetch`). The double assertion bridges two incompatible generic shapes;
  // the invariant we rely on is that the stub only ever *returns* values shaped
  // like `Response`/`Promise<Response>` — which `jsonResponse` guarantees — and
  // that the code under test calls it with a `(url, init)` pair, matching the
  // `impl` parameter type above. Nothing is widened at runtime; this only
  // satisfies the type checker, and every call site goes through `mockFetch`,
  // so a stub cannot escape into non-test code.
  const fn = vi.fn(impl) as unknown as FetchMock;
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** Minimal Response carrying `ok`/`status`/`json` — the only surface used. */
export function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

/**
 * Await a call that MUST reject and hand back the error typed as Error.
 *
 * Why not `.catch(e => e as LocalBridgeError)`: the promise is
 * `Promise<CompletionResponse | LocalBridgeError>`, so the catch result is a
 * union and `.message` does not exist on it. A cast would paper over that. This
 * helper narrows honestly — it fails loudly if the call resolves — so tests read
 * naturally and stay type-sound.
 */
export async function rejection(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (e) {
    return e as Error;
  }
  throw new Error('expected the call to reject, but it resolved');
}

/** Reset the env knobs the bridge reads, so suites cannot leak into each other. */
export function clearBridgeEnv(): void {
  delete process.env.HERMES_AGENT_URL;
  delete process.env.HERMES_AGENT_PATH;
  delete process.env.OPENCLAW_URL;
  delete process.env.OPENCLAW_PATH;
}
