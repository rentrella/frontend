import { cookies, headers as requestHeaders } from "next/headers";
import { NextResponse } from "next/server";
import { fetchSchoolWeather } from "../lib/weather-server";

type BackendProxyOptions = {
  body?: unknown;
  method?: "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
  token?: string;
  deviceKey?: string;
  remember?: boolean;
};

function getBackendUrl(path: string) {
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) return null;
  return new URL(path.replace(/^\//, ""), baseUrl.replace(/\/?$/, "/"));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getMessage(payload: unknown, fallback: string) {
  if (!isRecord(payload)) return fallback;
  const message = payload.msg ?? payload.message ?? payload.error;
  return typeof message === "string" && message.trim() ? message : fallback;
}

function failure(status: number, msg: string) {
  return NextResponse.json({ status: "error", msg }, { status });
}

// Role is a presentation hint only. Spring Security verifies all admin requests.
function claims(token: string) {
  try {
    return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as {
      role?: string;
      exp?: number;
    };
  } catch {
    return {};
  }
}

export async function proxyBackend(
  path: string,
  { body, method = "GET", token, remember, deviceKey }: BackendProxyOptions = {},
) {
  if (method !== "GET" && (await requestHeaders()).get("sec-fetch-site") === "cross-site") {
    return failure(403, "허용되지 않은 요청입니다.");
  }
  const url = getBackendUrl(path);
  if (!url) return failure(500, "API_BASE_URL이 설정되어 있지 않습니다.");

  const jar = await cookies();
  const logout = path === "/auth/logout";
  const reissue = path === "/auth/reissue";
  const refreshToken = jar.get("rentrella-refresh")?.value;
  function clearSession() {
    jar.delete("rentrella-access");
    jar.delete("rentrella-refresh");
    jar.delete("rentrella-remember");
  }
  if (logout) clearSession();
  if (reissue || logout) {
    if (!refreshToken) {
      return logout ? new NextResponse(null, { status: 204 }) : failure(401, "로그인이 필요합니다.");
    }
    body = { refreshToken };
  }
  const deviceRequest = path.startsWith("/api/commands/");
  if (deviceRequest) {
    if (!deviceKey?.trim()) return failure(401, "기기 인증이 필요합니다.");
  } else if (!path.startsWith("/auth/") || path === "/auth/account") {
    token ??= jar.get("rentrella-access")?.value;
    if (!token) return failure(401, "로그인이 필요합니다.");
  }

  const headers = new Headers({
    Accept: "application/json",
    "ngrok-skip-browser-warning": "true",
  });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (deviceRequest && deviceKey) headers.set("X-Device-Key", deviceKey);
  else if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    const response = path === "/weather" && method === "GET" && token
      ? await fetchSchoolWeather(url, token, 15000) : await fetch(url, {
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      headers,
      method,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const text = await response.text();
    let payload: unknown = null;
    if (text && response.headers.get("content-type")?.includes("json")) {
      try {
        payload = JSON.parse(text) as unknown;
      } catch {
        return failure(502, "서버 응답을 읽을 수 없습니다.");
      }
    }
    if (!response.ok) {
      if (reissue && [400, 401, 403].includes(response.status)) {
        clearSession();
        return failure(401, "로그인이 만료되었습니다.");
      }
      return failure(response.status, getMessage(payload, `서버 요청 실패 (${response.status})`));
    }
    if (path === "/auth/login" || reissue) {
      if (!isRecord(payload) || typeof payload.accessToken !== "string" || !payload.accessToken ||
          typeof payload.refreshToken !== "string" || !payload.refreshToken) {
        return failure(502, "로그인 응답을 확인할 수 없습니다.");
      }
      const persistent = remember ?? jar.has("rentrella-remember");
      const exp = claims(payload.refreshToken).exp;
      const options = {
        httpOnly: true, sameSite: "lax" as const, path: "/",
        secure: process.env.NODE_ENV === "production",
        expires: persistent && exp ? new Date(exp * 1000) : undefined,
      };
      jar.set("rentrella-access", payload.accessToken, options);
      jar.set("rentrella-refresh", payload.refreshToken, options);
      if (persistent) jar.set("rentrella-remember", "1", options);
      else jar.delete("rentrella-remember");
      return NextResponse.json({ role: claims(payload.accessToken).role ?? "USER" });
    }
    if (path === "/auth/password/reset" || (path === "/auth/account" && method === "DELETE")) clearSession();
    if (response.status === 204 || (!text && response.status === 202)) {
      return new NextResponse(null, { status: response.status });
    }
    if (payload === null) return failure(502, "서버에서 올바른 데이터를 받지 못했습니다.");
    if (path === "/profile" && isRecord(payload) && token) {
      payload.role = claims(token).role ?? "USER";
    }
    return NextResponse.json(payload, {
      status: response.status, headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return failure(502, "네트워크가 불안정합니다. 잠시 후 다시 시도해 주세요.");
  }
}
