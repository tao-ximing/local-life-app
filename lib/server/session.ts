import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { env } from "@/lib/env";
import { query, withTransaction } from "@/lib/server/db";

export const SESSION_COOKIE_NAME = "sprout.sid";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14;

// 32 random bytes, base64url without padding.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface Session {
  username: string;
  expiresAt: string;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Fingerprint of the configured credentials. Stored with each session so that
 * changing AUTH_USERNAME / AUTH_PASSWORD invalidates every existing session.
 */
function credentialFingerprint() {
  return createHmac("sha256", env.SESSION_SECRET)
    .update(`${env.AUTH_USERNAME}\u0000${env.AUTH_PASSWORD}`)
    .digest("hex");
}

function safeEqual(a: string, b: string) {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

declare global {
  var __sproutCredentialSync: Promise<void> | undefined;
}

/**
 * Once per process: if the configured credentials differ from the ones the
 * stored sessions were issued under, delete every session. Credentials only
 * change via .env.local + restart, so checking once per process is enough, and
 * it means switching back to old credentials can never revive old sessions.
 */
export function syncCredentialEpoch() {
  if (!global.__sproutCredentialSync) {
    global.__sproutCredentialSync = withTransaction(async (client) => {
      const fingerprint = credentialFingerprint();
      const { rows } = await client.query<{ credential_fp: string }>(
        "SELECT credential_fp FROM auth_state WHERE id = 1 FOR UPDATE",
      );

      if (rows[0]?.credential_fp === fingerprint) {
        return;
      }

      await client.query("DELETE FROM auth_sessions");
      await client.query(
        `
          INSERT INTO auth_state (id, credential_fp) VALUES (1, $1)
          ON CONFLICT (id) DO UPDATE SET credential_fp = EXCLUDED.credential_fp
        `,
        [fingerprint],
      );
    }).catch((error) => {
      global.__sproutCredentialSync = undefined;
      throw error;
    });
  }

  return global.__sproutCredentialSync;
}

export function credentialsMatch(username: string, password: string) {
  const userOk = safeEqual(username, env.AUTH_USERNAME);
  const passOk = safeEqual(password, env.AUTH_PASSWORD);
  return userOk && passOk;
}

export async function createSession(username: string) {
  const token = randomBytes(32).toString("base64url");

  await syncCredentialEpoch();
  await query("DELETE FROM auth_sessions WHERE expires_at <= NOW()");
  await query(
    `
      INSERT INTO auth_sessions (token_hash, username, credential_fp, expires_at)
      VALUES ($1, $2, $3, NOW() + make_interval(secs => $4))
    `,
    [hashToken(token), username, credentialFingerprint(), SESSION_MAX_AGE],
  );

  return token;
}

/** Returns the session for a cookie value, or null. Never throws on malformed input. */
export async function getSession(token: string | undefined | null): Promise<Session | null> {
  if (!token || !TOKEN_PATTERN.test(token)) {
    return null;
  }

  await syncCredentialEpoch();

  const { rows } = await query<{ username: string; credential_fp: string; expires_at: Date }>(
    `
      SELECT username, credential_fp, expires_at
      FROM auth_sessions
      WHERE token_hash = $1 AND expires_at > NOW()
    `,
    [hashToken(token)],
  );
  const row = rows[0];

  if (!row || row.username !== env.AUTH_USERNAME || !safeEqual(row.credential_fp, credentialFingerprint())) {
    return null;
  }

  return { username: row.username, expiresAt: new Date(row.expires_at).toISOString() };
}

export async function revokeSession(token: string | undefined | null) {
  if (!token || !TOKEN_PATTERN.test(token)) {
    return;
  }

  await query("DELETE FROM auth_sessions WHERE token_hash = $1", [hashToken(token)]);
}
