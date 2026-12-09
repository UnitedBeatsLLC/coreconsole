import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LocalOrchestratorClient, LocalBridgeError } from './local-bridge';
import {
  jsonResponse,
  mockFetch,
  rejection,
  clearBridgeEnv,
} from './local-bridge.testkit';

/**
 * Failure modes. The whole design rests on NOT collapsing these into an empty
 * success, so each one is pinned separately: an unreachable host, a non-200,
 * and a 200 carrying no text are three different operational problems and a
 * caller must be able to tell them apart.
 */
describe('LocalOrchestratorClient.complete — failure modes', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    clearBridgeEnv();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws when the endpoint cannot be reached', async () => {
    mockFetch(async () => {
      throw new Error('ECONNREFUSED');
    });

    await expect(
      new LocalOrchestratorClient('Hermes Agent').complete({ prompt: 'x' })
    ).rejects.toBeInstanceOf(LocalBridgeError);
  });

  it('reports the endpoint it tried when unreachable', async () => {
    mockFetch(async () => {
      throw new Error('ECONNREFUSED');
    });

    const err = await rejection(
      new LocalOrchestratorClient('OpenClaw').complete({ prompt: 'x' })
    );

    // The operator needs the URL to know what to start, not just "failed".
    expect(String(err.message)).toContain('OpenClaw');
    expect(String(err.message)).toContain('127.0.0.1:3031');
  });

  it('throws on a non-2xx status rather than returning empty text', async () => {
    mockFetch(async () => jsonResponse({ error: 'boom' }, 500));

    const err = await rejection(
      new LocalOrchestratorClient('Hermes Agent').complete({ prompt: 'x' })
    );

    expect(String(err.message)).toContain('500');
  });

  it('throws when the reply carries no completion text', async () => {
    mockFetch(async () => jsonResponse({ choices: [] }));

    // The load-bearing case: a "successful" empty reply must never reach
    // downstream code, where it is indistinguishable from a real answer.
    await expect(
      new LocalOrchestratorClient('Hermes Agent').complete({ prompt: 'x' })
    ).rejects.toBeInstanceOf(LocalBridgeError);
  });

  it('treats an empty string as missing text', async () => {
    mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: '' } }] })
    );

    await expect(
      new LocalOrchestratorClient('OpenClaw').complete({ prompt: 'x' })
    ).rejects.toBeInstanceOf(LocalBridgeError);
  });

  it('surfaces a timeout as a bridge error, not a hang', async () => {
    mockFetch(async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    });

    const err = await rejection(
      new LocalOrchestratorClient('Hermes Agent').complete({ prompt: 'x' })
    );
    expect(err).toBeInstanceOf(LocalBridgeError);
    expect(String(err.message)).toContain('unreachable');
  });

  it('carries the original cause for network failures', async () => {
    const original = new Error('ECONNREFUSED');
    mockFetch(async () => {
      throw original;
    });

    const err = await rejection(
      new LocalOrchestratorClient('OpenClaw').complete({ prompt: 'x' })
    );
    expect((err as LocalBridgeError).cause).toBe(original);
  });
});
