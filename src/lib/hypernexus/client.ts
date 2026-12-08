/**
 * HyperNexus Client
 *
 * Connects AiCRM to a running HyperNexus "TN Kernel" control plane
 * (https://github.com/HyperNexusllc/HyperNexus), enabling shared persistent
 * memory, agent chat routing, and status across both systems.
 *
 * Kernel defaults to http://127.0.0.1:7778.
 * Override with HYPERNEXUS_URL in .env.
 */

const HYPERNEXUS_URL = process.env.HYPERNEXUS_URL || 'http://127.0.0.1:7778';

export interface KernelHealth {
  ok: boolean;
  service?: string;
  version?: string;
  uptimeSec?: number;
  baseUrl?: string;
}

/**
 * Narrow an untrusted HyperNexus response to a KernelHealth, or reject it.
 *
 * Same reasoning as the session-token guard in `src/lib/auth/jwt.ts`: this used to be
 * `res.data as unknown as KernelHealth`, asserting that whatever a third-party process
 * put on the wire is the shape we hoped for. `kernelFetch`'s error path already returns
 * `{ error: string }` in `data`, so that cast could hand the caller an object with
 * `ok: undefined` and let it report a healthy kernel from a failed request. Validating
 * here means a malformed or hostile response degrades to `null` — the same signal as
 * unreachable — instead of being believed.
 */
function isKernelHealth(value: unknown): value is KernelHealth {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const optString = v.service === undefined || typeof v.service === 'string';
  const optVersion = v.version === undefined || typeof v.version === 'string';
  const optUptime = v.uptimeSec === undefined || typeof v.uptimeSec === 'number';
  const optBase = v.baseUrl === undefined || typeof v.baseUrl === 'string';
  return typeof v.ok === 'boolean' && optString && optVersion && optUptime && optBase;
}

export interface MemoryEntry {
  id?: string;
  namespace?: string;
  type?: string;
  content: string;
  tags?: string[];
  createdAt?: string;
}

interface KernelResponse<T> {
  success?: boolean;
  data?: T;
  error?: string;
  [key: string]: unknown;
}

async function kernelFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: KernelResponse<T> }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${HYPERNEXUS_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
    const data = (await res.json().catch(() => ({}))) as KernelResponse<T>;
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: {
        error: err instanceof Error ? err.message : 'HyperNexus unreachable',
      },
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function hypernexusHealth(): Promise<KernelHealth | null> {
  const res = await kernelFetch<KernelHealth>('/health');
  if (!res.ok) return null;
  // The kernel's /health endpoint returns { ok, service, version, ... } directly.
  // Reject rather than cast — see isKernelHealth.
  return isKernelHealth(res.data) ? res.data : null;
}

export async function hypernexusMemoryAdd(entry: MemoryEntry) {
  const res = await kernelFetch<MemoryEntry>('/api/agent-memory/add', {
    method: 'POST',
    body: JSON.stringify({
      namespace: entry.namespace || 'aicrm',
      type: entry.type || 'working',
      content: entry.content,
      tags: entry.tags || [],
    }),
  });
  return res;
}

export async function hypernexusMemorySearch(query: string, limit = 10) {
  const res = await kernelFetch<{ results?: unknown[] }>(
    `/api/agent-memory/search?query=${encodeURIComponent(query)}&limit=${limit}`
  );
  return res;
}

export async function hypernexusChat(prompt: string) {
  const res = await kernelFetch<{ response?: string; reply?: string }>(
    '/api/agent/chat',
    {
      method: 'POST',
      body: JSON.stringify({ message: prompt }),
    }
  );
  return res;
}

export { HYPERNEXUS_URL };
