import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'local-dev-jwt-secret-at-least-32-chars!!'
);

const COOKIE_NAME = 'aicrm-session';

export interface SessionPayload {
  userId: string;
  email: string;
  role: string;
  brokerageId?: string;
  agentId?: string;
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);
}

/**
 * Narrow an untrusted JWT payload to a SessionPayload, or reject it.
 *
 * WHY THIS EXISTS INSTEAD OF A CAST: this file used to do
 * `return payload as unknown as SessionPayload`, which the project README forbids
 * (`as unknown as` is a type error you wrote on purpose). The cast was worse than a
 * style problem, though: `jwtVerify` hands back arbitrary claims, and a double cast
 * declares them to be whatever we wish they were. A token carrying `userId: 42` or
 * `role: ["admin"]` would have been believed and flowed into every tenant lookup
 * downstream. Verifying the shape here means a malformed claim fails the same way a
 * forged signature does — `null`, unauthenticated — instead of half-working.
 *
 * Unknown extra claims are tolerated on purpose: adding a claim to a token should not
 * invalidate existing sessions.
 */
function isSessionPayload(value: unknown): value is SessionPayload {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const isString = (k: string, optional = false): boolean =>
    optional ? v[k] === undefined || typeof v[k] === 'string' : typeof v[k] === 'string';
  return (
    isString('userId') &&
    isString('email') &&
    isString('role') &&
    isString('brokerageId', true) &&
    isString('agentId', true)
  );
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    // Reject rather than cast: see isSessionPayload for why the difference matters.
    return isSessionPayload(payload) ? payload : null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(COOKIE_NAME);
  if (!sessionCookie?.value) return null;
  return verifySessionToken(sessionCookie.value);
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
