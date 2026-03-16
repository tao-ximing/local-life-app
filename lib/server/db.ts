import { readFile } from "node:fs/promises";
import path from "node:path";

import { Pool, type PoolClient, type QueryResultRow } from "pg";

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
  });

if (!global.__localLifePool) {
  global.__localLifePool = pool;
}

async function initializeDatabase() {
  const schemaPath = path.join(process.cwd(), "db", "schema.sql");
  const schemaSql = await readFile(schemaPath, "utf8");
  const client = await pool.connect();

  try {
    await client.query(schemaSql);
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
