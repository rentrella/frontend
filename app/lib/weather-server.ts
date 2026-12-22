import "server-only";

// Both the page and the API proxy use the same authenticated cache entry.
export function fetchSchoolWeather(url: URL, token: string, timeout: number) {
  // Cached weather must not extend an expired access token's lifetime.
  // Signature verification remains the backend's responsibility on cache fill.
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { exp?: number };
    if (typeof claims.exp === "number" && claims.exp * 1000 <= Date.now()) {
      return Promise.resolve(Response.json({ msg: "로그인이 필요합니다." }, { status: 401 }));
    }
  } catch { /* Let the backend reject malformed tokens. */ }
  return fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "ngrok-skip-browser-warning": "true" },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(timeout),
    redirect: "error",
  });
}
