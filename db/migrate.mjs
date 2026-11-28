// Shared by the app (lib/server/db.ts) and `npm run db:init` (scripts/setup-db.mjs).
//
// 1. db/schema.sql      – idempotent DDL + seed-if-empty. Safe to run on every start.
// 2. db/migrations/*.sql – one-time data changes, applied in filename order and
//                          recorded in schema_migrations so each runs exactly once.
//
// Never put UPDATE/DELETE of user data in schema.sql; add a new migration file instead.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const LOCK_KEY = 727_420_113; // arbitrary constant for pg_advisory_lock

// Every migration this version of the code needs, in order. Bundled with the
// app, so a deployment that is missing a file (or has an unlisted one) fails
// loudly instead of reporting "ready". Add new migrations here AND as a file.
export const REQUIRED_MIGRATIONS = [
  "001_legacy_cleanup.sql",
  "002_normalize_upload_paths.sql",
  "003_todo_uuid_ids.sql",
  "004_profile_range_checks.sql",
];

/** @param {import("pg").PoolClient | import("pg").Client} client @param {string} rootDir */
export async function migrate(client, rootDir = process.cwd()) {
  const dbDir = path.join(rootDir, "db");
  const migrationsDir = path.join(dbDir, "migrations");

  // Wait at most 30 s for another process's migration; migrations themselves
  // may run longer than the app's normal statement timeout.
  await client.query("SET lock_timeout = '30s'");
  await client.query("SET statement_timeout = 0");
  await client.query("SELECT pg_advisory_lock($1)", [LOCK_KEY]);

  try {
    await client.query(await readFile(path.join(dbDir, "schema.sql"), "utf8"));

    // A missing or unreadable migrations directory is a deployment error, not "no migrations".
    const files = (await readdir(migrationsDir))
      .filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name))
      .sort();
    const missing = REQUIRED_MIGRATIONS.filter((name) => !files.includes(name));
    const unlisted = files.filter((name) => !REQUIRED_MIGRATIONS.includes(name));

    if (missing.length > 0 || unlisted.length > 0) {
      throw new Error(
        `Migration files do not match REQUIRED_MIGRATIONS (missing: ${missing.join(", ") || "none"}; ` +
          `unlisted: ${unlisted.join(", ") || "none"}).`,
      );
    }
    const { rows } = await client.query("SELECT name FROM schema_migrations");
    const applied = new Set(rows.map((row) => row.name));
    const ran = [];

    for (const name of files) {
      if (applied.has(name)) {
        continue;
      }

      const sql = await readFile(path.join(migrationsDir, name), "utf8");

      await client.query("BEGIN");

      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await client.query("COMMIT");
        ran.push(name);
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${name} failed: ${error instanceof Error ? error.message : error}`);
      }
    }

    return ran;
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [LOCK_KEY]);
    await client.query("RESET lock_timeout");
    await client.query("RESET statement_timeout");
  }
}
