import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Add it to .env.local before running db:init.");
  process.exit(1);
}

const schemaPath = path.join(process.cwd(), "db", "schema.sql");
const schemaSql = await readFile(schemaPath, "utf8");
const client = new Client({ connectionString: process.env.DATABASE_URL });

try {
  await client.connect();
  await client.query(schemaSql);
  console.log("Database schema initialized successfully.");
} catch (error) {
  console.error("Failed to initialize database:", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
