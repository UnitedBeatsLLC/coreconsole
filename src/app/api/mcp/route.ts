import { NextRequest, NextResponse } from 'next/server';
import { requireBrokerageSession } from '@/lib/auth/session-guard';
import { handleMCPRequest } from '@/lib/mcp/server';
import { rateLimit, getClientIp } from '@/lib/rate-limit';

/**
 * HyperNexus MCP endpoint.
 *
 * Accepts JSON-RPC 2.0 requests over HTTP POST. Compatible with
 * MCP HTTP transport (https://modelcontextprotocol.io).
 *
 * Authentication:
 *   - Session cookie (browser / same-origin clients)
 *   - OR `Authorization: Bearer <MCP_TOKEN>` header (external agents)
 *     where MCP_TOKEN is set in your environment.
 */
export async function POST(request: NextRequest) {
  const rl = rateLimit({
    limit: 120,
    windowMs: 60 * 1000,
    identifier: `mcp:${getClientIp(request)}`,
  });

  if (!rl.success) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  // JSON-RPC error envelope. MCP clients cannot parse a plain REST 401 body, so
  // every failure on this route must be shaped as a JSON-RPC error object.
  const rpcError = (code: number, message: string, status: number) =>
    NextResponse.json({ jsonrpc: '2.0', id: null, error: { code, message } }, { status });

  // Authenticate via session cookie OR bearer token. Both paths must resolve to a
  // BROKERAGE-BOUND principal, because every tool on this surface scopes its queries
  // by `brokerageId`.
  const authHeader = request.headers.get('authorization');

  // Extract the token up front rather than asserting `authHeader!` inside the branch.
  // The assertion would be "obviously safe" because the guard implies non-null — which
  // is exactly how the `brokerageId!` bug below survived review. This patch should not
  // reintroduce an unchecked assertion while removing the one that leaked tenant data.
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length)
    : null;

  // Built here rather than per-branch so both principals end up with one shape, and
  // so `brokerageId` is a verified non-empty string in both cases (see below).
  let session: { brokerageId: string; agentId?: string };

  if (bearerToken !== null) {
    const expected = process.env.MCP_TOKEN;
    if (!expected || bearerToken !== expected) {
      return rpcError(-32001, 'Invalid MCP token', 401);
    }
    // Token auth: resolve brokerage from token (single-brokerage dev mode)
    const firstAgent = await import('@/lib/db/prisma').then((m) =>
      m.default.agent.findFirst({ select: { id: true, brokerageId: true } })
    );
    if (!firstAgent) {
      return rpcError(-32001, 'No brokerage found', 404);
    }
    session = { brokerageId: firstAgent.brokerageId, agentId: firstAgent.id };
  } else {
    // The guard narrows `brokerageId` to a non-empty string and FAILS CLOSED
    // otherwise. This route previously did `brokerageId: s.brokerageId!` — a
    // non-null assertion on an OPTIONAL field. When it was absent, the resulting
    // `where: { brokerageId: undefined }` made Prisma drop the filter entirely and
    // every tool returned ALL tenants' data. The `!` suppressed the exact check that
    // would have caught it.
    const auth = await requireBrokerageSession((message) => rpcError(-32001, message, 401));
    if (auth instanceof NextResponse) return auth;
    session = { brokerageId: auth.session.brokerageId, agentId: auth.session.agentId };
  }

  let body: { method?: string; params?: Record<string, unknown>; id?: number | string | null };

  try {
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON' } },
      { status: 400 }
    );
  }

  const { method, params = {}, id = null } = body;

  if (!method) {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: method required' } },
      { status: 400 }
    );
  }

  const response = await handleMCPRequest(method, params, id, session);
  return NextResponse.json(response);
}
