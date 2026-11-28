// Runs once when the Next.js server process starts (before it serves requests).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const { ensureDatabase } = await import("@/lib/server/db");
  const { syncCredentialEpoch } = await import("@/lib/server/session");

  try {
    // Apply pending migrations, then invalidate all sessions if the configured
    // credentials changed since the last start (so a later switch back to old
    // credentials can't revive them). Both are retried lazily on first use if
    // the database is unavailable right now.
    await ensureDatabase();
    await syncCredentialEpoch();
  } catch (error) {
    console.error("Startup database check failed; will retry on first request:", error);
  }
}
