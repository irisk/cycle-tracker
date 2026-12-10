/**
 * Session check with one automatic retry, plus the messages shown when it fails.
 * No React or Supabase imports, so it can be tested on its own.
 * The web and mobile apps each keep a copy of this file: change both.
 */

// When Supabase is paused, the request hangs without an answer or an error.
const TIMEOUT_MS = 8000;

export function isConnectionError(err: unknown): boolean {
  // Supabase's own name for "the request failed, trying again may help"
  if (err instanceof Error && err.name === "AuthRetryableFetchError") return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return ["failed to fetch", "network", "load failed", "timed out"].some((s) => msg.includes(s));
}

async function attempt<T extends { error: Error | null }>(
  getSession: () => Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      getSession(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Request timed out")), timeoutMs);
      }),
    ]);
    if (result.error) throw result.error;
    return result;
  } finally {
    clearTimeout(timer);
  }
}

/** Retries once, and only when the connection failed. Other errors go straight through. */
export async function getSessionWithRetry<T extends { error: Error | null }>(
  getSession: () => Promise<T>,
  timeoutMs = TIMEOUT_MS
): Promise<T> {
  try {
    return await attempt(getSession, timeoutMs);
  } catch (err) {
    if (!isConnectionError(err)) throw err;
    return attempt(getSession, timeoutMs);
  }
}

/** failedChecks: how many checks in a row have failed, including this one. */
export function describeSessionError(err: unknown, failedChecks: number): string {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (msg.includes("paused") || msg.includes("inactive")) {
    return "The database is paused due to inactivity. You can restart it from the Supabase dashboard.";
  }
  if (isConnectionError(err)) {
    return failedChecks > 1
      ? "Still can't connect. Check your internet connection. If that's fine, the database may be paused."
      : "Couldn't connect. Check your internet connection and try again.";
  }
  return "Something went wrong. Try again in a moment.";
}
