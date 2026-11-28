import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

import { migrate } from "@/db/migrate.mjs";
import { env } from "@/lib/env";

declare global {
  var __localLifePool: Pool | undefined;
  var __localLifeInit: Promise<void> | undefined;
}

const pool =
  global.__localLifePool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: 5,
    // Fail fast instead of hanging requests when PostgreSQL is down or stuck.
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });

if (!global.__localLifePool) {
  global.__localLifePool = pool;
}

async function initializeDatabase() {
  const client = await pool.connect();

  try {
    await migrate(client);
  } finally {
    client.release();
  }
}

export async function ensureDatabase() {
  if (!global.__localLifeInit) {
    global.__localLifeInit = initializeDatabase().catch((error) => {
      global.__localLifeInit = undefined;
      throw error;
    });
  }

  await global.__localLifeInit;
}

export async function query<T extends QueryResultRow>(text: string, values?: unknown[]) {
  await ensureDatabase();
  return pool.query<T>(text, values);
}

export async function withClient<T>(fn: (client: PoolClient) => Promise<T>) {
  await ensureDatabase();
  const client = await pool.connect();

  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

/** Runs fn inside BEGIN/COMMIT on a dedicated client; rolls back on any error. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>) {
  return withClient(async (client) => {
    await client.query("BEGIN");

    try {
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

export type Runner = <T extends QueryResultRow>(text: string, values?: unknown[]) => Promise<QueryResult<T>>;

/**
 * Runs read-only fn inside one REPEATABLE READ snapshot, so every query it makes
 * sees the same committed state (no mixing of before/after a concurrent save).
 */
export async function withSnapshot<T>(fn: (run: Runner) => Promise<T>) {
  return withClient(async (client) => {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");

    try {
      const run: Runner = (text, values) => client.query(text, values);
      const result = await fn(run);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}
