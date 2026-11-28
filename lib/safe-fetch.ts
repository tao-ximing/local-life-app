/**
 * fetch() that never rejects: a network failure (offline, connection dropped)
 * becomes a 503 response, so every caller's existing `!response.ok` branch
 * shows an error instead of failing silently with an unhandled rejection.
 */
export async function safeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (init?.signal?.aborted) {
      throw error;
    }

    return new Response("{}", { status: 503, headers: { "Content-Type": "application/json" } });
  }
}

/** Sends JSON and reports whether the server accepted it. */
export async function sendJson(url: string, method: "PUT" | "POST", body: unknown, keepalive = false) {
  const response = await safeFetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive,
  });

  return response.ok;
}
