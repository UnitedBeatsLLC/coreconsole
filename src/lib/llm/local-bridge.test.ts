import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LocalOrchestratorClient } from './local-bridge';
import { jsonResponse, mockFetch } from './local-bridge.testkit';

/**
 * Happy-path mapping: an OpenAI-shaped reply becomes our CompletionResponse.
 * Field-name translation and request shaping live here; the failure modes that
 * the design deliberately keeps distinct are covered in local-bridge.errors.
 */
describe('LocalOrchestratorClient.complete — request and response shape', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    delete process.env.HERMES_AGENT_URL;
    delete process.env.HERMES_AGENT_PATH;
    delete process.env.OPENCLAW_URL;
    delete process.env.OPENCLAW_PATH;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('maps an OpenAI-shaped reply onto CompletionResponse', async () => {
    mockFetch(async () =>
      jsonResponse({
        model: 'hermes-local',
        choices: [{ message: { content: 'hello from hermes' } }],
        usage: {
          prompt_tokens: 10,
          completion_tokens: 5,
          total_tokens: 15,
        },
      })
    );

    const res = await new LocalOrchestratorClient('Hermes Agent').complete({
      prompt: 'hi',
    });

    expect(res.text).toBe('hello from hermes');
    expect(res.provider).toBe('Hermes Agent');
    expect(res.model).toBe('hermes-local');
    // Usage is translated from the wire's snake_case to our camelCase.
    expect(res.usage?.promptTokens).toBe(10);
    expect(res.usage?.completionTokens).toBe(5);
    expect(res.usage?.totalTokens).toBe(15);
    // A local run is measured, never faked.
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('accepts the legacy choices[0].text spelling too', async () => {
    mockFetch(async () => jsonResponse({ choices: [{ text: 'legacy shape' }] }));

    const res = await new LocalOrchestratorClient('OpenClaw').complete({
      prompt: 'hi',
    });
    expect(res.text).toBe('legacy shape');
  });

  it('folds a system prompt in as a leading system message', async () => {
    const fetchMock = mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );

    await new LocalOrchestratorClient('Hermes Agent').complete({
      system: 'you are a crm',
      prompt: 'do the thing',
    });

    const sent = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(sent.messages).toEqual([
      { role: 'system', content: 'you are a crm' },
      { role: 'user', content: 'do the thing' },
    ]);
  });

  it('omits the system message entirely when none was supplied', async () => {
    const fetchMock = mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );

    await new LocalOrchestratorClient('Hermes Agent').complete({ prompt: 'x' });

    const sent = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(sent.messages).toHaveLength(1);
    expect(sent.messages[0].role).toBe('user');
  });

  it('passes temperature and maxTokens through when given', async () => {
    const fetchMock = mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );

    await new LocalOrchestratorClient('Hermes Agent').complete({
      prompt: 'x',
      temperature: 0.2,
      maxTokens: 64,
    });

    const sent = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    expect(sent.temperature).toBe(0.2);
    expect(sent.max_tokens).toBe(64);
  });

  it('omits sampling fields when not specified', async () => {
    const fetchMock = mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );

    await new LocalOrchestratorClient('Hermes Agent').complete({ prompt: 'x' });

    const sent = JSON.parse(
      (fetchMock.mock.calls[0][1] as RequestInit).body as string
    );
    // Absent means "let the orchestrator decide", NOT "send undefined", which
    // some servers reject and others coerce into 0.
    expect(sent).not.toHaveProperty('temperature');
    expect(sent).not.toHaveProperty('max_tokens');
  });

  it('honours a base-URL override from env', async () => {
    process.env.HERMES_AGENT_URL = 'http://10.0.0.5:9999/';
    const fetchMock = mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );

    await new LocalOrchestratorClient('Hermes Agent').complete({ prompt: 'x' });

    // Trailing slash is normalised so we never build a URL with `//v1`.
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://10.0.0.5:9999/v1/chat/completions'
    );
  });

  it('honours a path override from env', async () => {
    process.env.OPENCLAW_PATH = '/custom/complete';
    const fetchMock = mockFetch(async () =>
      jsonResponse({ choices: [{ message: { content: 'ok' } }] })
    );

    await new LocalOrchestratorClient('OpenClaw').complete({ prompt: 'x' });

    expect(String(fetchMock.mock.calls[0][0])).toContain('/custom/complete');
  });
});
