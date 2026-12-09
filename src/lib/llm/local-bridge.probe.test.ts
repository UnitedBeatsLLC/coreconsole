import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  probeLocalProvider,
  isLocalProvider,
  createLocalProviderClient,
} from './local-bridge';
import {
  jsonResponse,
  mockFetch,
  clearBridgeEnv,
} from './local-bridge.testkit';

/**
 * Liveness probing and the public guards. A green probe means "answering",
 * never "fully working" — see the doc comment on probeLocalProvider — so these
 * tests pin exactly which question the probe does and does not answer.
 */
describe('probeLocalProvider', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    clearBridgeEnv();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports reachability and the URL it checked', async () => {
    mockFetch(async () => jsonResponse({}, 200));

    const probe = await probeLocalProvider('Hermes Agent');
    expect(probe.reachable).toBe(true);
    expect(probe.baseUrl).toBe('http://127.0.0.1:3030');
    expect(probe.detail).toBe('HTTP 200');
  });

  it('treats a 4xx as reachable — the service is up, the path is wrong', async () => {
    mockFetch(async () => jsonResponse({}, 404));

    // Only 5xx counts as "not serving". A 404 on the root path is normal for
    // an orchestrator that only exposes /v1/*, and would be a false alarm.
    const probe = await probeLocalProvider('OpenClaw');
    expect(probe.reachable).toBe(true);
    expect(probe.detail).toBe('HTTP 404');
  });

  it('does not call a 5xx server reachable', async () => {
    mockFetch(async () => jsonResponse({}, 503));

    const probe = await probeLocalProvider('OpenClaw');
    expect(probe.reachable).toBe(false);
    expect(probe.detail).toBe('HTTP 503');
  });

  it('reports unreachable with the underlying reason', async () => {
    mockFetch(async () => {
      throw new Error('ECONNREFUSED');
    });

    const probe = await probeLocalProvider('Hermes Agent');
    expect(probe.reachable).toBe(false);
    expect(probe.detail).toContain('ECONNREFUSED');
  });

  it('honours an env override when probing', async () => {
    process.env.HERMES_AGENT_URL = 'http://10.0.0.5:9999';
    mockFetch(async () => jsonResponse({}, 200));

    const probe = await probeLocalProvider('Hermes Agent');
    expect(probe.baseUrl).toBe('http://10.0.0.5:9999');
  });
});

describe('guards and factory', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    clearBridgeEnv();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('recognises only the two local providers', () => {
    expect(isLocalProvider('Hermes Agent')).toBe(true);
    expect(isLocalProvider('OpenClaw')).toBe(true);
    expect(isLocalProvider('OpenAI')).toBe(false);
    expect(isLocalProvider('')).toBe(false);
  });

  it('factory returns a working client', async () => {
    mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );

    const client = createLocalProviderClient('OpenClaw');
    const res = await client.complete({ prompt: 'x' });
    expect(res.provider).toBe('OpenClaw');
  });
});
