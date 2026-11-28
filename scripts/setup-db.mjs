import pg from "pg";

import { migrate } from "../db/migrate.mjs";

const { Client } = pg;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Add it to .env.local before running db:init.");
  process.exit(1);
}

const client = new Client({ connectionString: process.env.DATABASE_URL });

try {
  await client.connect();
  const ran = await migrate(client);
  console.log(
    ran.length > 0
      ? `Database ready. Applied migrations: ${ran.join(", ")}`
      : "Database ready. No pending migrations.",
  );
} catch (error) {
  console.error("Failed to initialize database:", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
