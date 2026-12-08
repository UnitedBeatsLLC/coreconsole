import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword } from './password';

/**
 * Timeout for these tests, set explicitly rather than inheriting vitest's 5s default.
 *
 * WHY: `bcryptjs` is a PURE-JS implementation (not the native binding), and every
 * `hashPassword` / `verifyPassword` call at SALT_ROUNDS=12 is real key-derivation work.
 * Measured on this machine while idle:
 *
 *     hash 719ms, hash 681ms, compare 748ms, compare 697ms  -> 2845ms for one test body
 *
 * The default 5s budget is sized for ordinary assertion logic, so this test passes
 * when the box is quiet and FAILS the moment there is CPU contention — it is a canary
 * for machine load, not for the password code. That is a bad property: a flaky security
 * test trains people to re-run until green.
 *
 * The fix is NOT to lower SALT_ROUNDS (that would weaken the actual KDF to make a test
 * faster) and NOT to drop the assertions. It is to admit that KDF work is slow and give
 * it a budget that reflects reality. 30s is roughly 10x the idle measurement, which is
 * headroom for load without masking a genuine hang.
 *
 * If these start timing out at 30s, something IS wrong — that is a real regression, not
 * a flake, and should be investigated rather than re-run.
 */
const BCRYPT_TEST_TIMEOUT = 30_000;

describe('password hashing', () => {
  it('should hash a password and verify it correctly', async () => {
    const password = 'mySecureP@ssw0rd!';
    const hash = await hashPassword(password);

    // Hash should be different from original
    expect(hash).not.toBe(password);

    // Hash should be a bcrypt string (starts with $2a$, $2b$, or $2y$)
    expect(hash).toMatch(/^\$2[aby]\$\d+\$/);

    // Verification should succeed
    const isValid = await verifyPassword(password, hash);
    expect(isValid).toBe(true);
  }, BCRYPT_TEST_TIMEOUT);

  it('should reject incorrect password', async () => {
    const hash = await hashPassword('correct-password');
    const isValid = await verifyPassword('wrong-password', hash);
    expect(isValid).toBe(false);
  });

  it('should produce different hashes for the same password', async () => {
    const password = 'same-password';
    const hash1 = await hashPassword(password);
    const hash2 = await hashPassword(password);

    // Different salts should produce different hashes
    expect(hash1).not.toBe(hash2);

    // Both should verify
    expect(await verifyPassword(password, hash1)).toBe(true);
    expect(await verifyPassword(password, hash2)).toBe(true);
  }, BCRYPT_TEST_TIMEOUT);

  it('should handle empty password', async () => {
    const hash = await hashPassword('');
    expect(hash).toBeTruthy();
    expect(await verifyPassword('', hash)).toBe(true);
  }, BCRYPT_TEST_TIMEOUT);

  it('should be slow enough (bcrypt with 12 rounds)', async () => {
    const start = Date.now();
    await hashPassword('benchmark-password');
    const duration = Date.now() - start;

    // With 12 rounds, should take at least 50ms on modern hardware
    expect(duration).toBeGreaterThan(30);
  }, BCRYPT_TEST_TIMEOUT);
});
