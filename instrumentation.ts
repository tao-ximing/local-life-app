// Runs once when the Next.js server process starts (before it serves requests).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  // Outbound requests (Open-Meteo) try IPv4 and IPv6 in turn; Node's default
  // 250 ms per attempt is shorter than the round trip to some of its servers,
  // and this host has no working IPv6, so every connect would time out.
  const net = await import("node:net");
  net.setDefaultAutoSelectFamilyAttemptTimeout(2000);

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
