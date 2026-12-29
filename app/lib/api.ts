import { clearResourceCache, invalidateResources } from "./resource-cache";
import { affectedReads } from "./mutation-effects";
import { announceSessionChange } from "./session-sync";

const translations: Record<string, string> = {
  "Invalid email or password.": "이메일 또는 비밀번호를 확인해 주세요.",
  "School email is required.": "학교 이메일을 입력해 주세요.",
  "Email already exists.": "이미 가입된 이메일입니다.",
  "Email is not registered.": "등록되지 않은 이메일입니다.",
  "Student information was not found.": "학적 정보를 찾지 못했습니다. 학교 이메일을 확인해 주세요.",
  "Email verification code not found.": "인증코드를 먼저 발송해 주세요.",
  "Email verification code is invalid or expired.": "인증코드가 올바르지 않거나 만료되었습니다.",
};

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : "요청을 처리하지 못했습니다. 다시 시도해 주세요.";
}

// A dashboard starts several requests together. Rotate the refresh token only once.
let refreshing: Promise<unknown> | undefined;
let generation = 0;
const pendingReads = new Map<string, Promise<unknown>>();

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export function api<T = void>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" | "PUT" = "GET",
  body?: unknown,
): Promise<T> {
  if (method !== "GET") {
    return request<T>(path, method, body).then(result => {
      // Reads started before a successful write may contain the old state.
      if (["auth/login", "auth/logout", "auth/password/reset", "auth/account"].includes(path)) {
        pendingReads.clear();
        clearResourceCache();
        announceSessionChange();
      } else {
        const affected = affectedReads(path);
        for (const read of pendingReads.keys()) {
          if (affected.includes(read.split("?")[0])) pendingReads.delete(read);
        }
        invalidateResources(affected);
      }
      return result;
    });
  }
  const pending = pendingReads.get(path);
  if (pending) return pending as Promise<T>;
  const read = request<T>(path, method, body).finally(() => {
    if (pendingReads.get(path) === read) pendingReads.delete(path);
  });
  pendingReads.set(path, read);
  return read;
}

async function request<T>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" | "PUT",
  body?: unknown,
): Promise<T> {
  const before = generation;
  const send = () => fetchWithTimeout("/api/" + path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => { throw new ApiError("네트워크가 불안정합니다. 잠시 후 다시 시도해 주세요.", 0); });
  let response = await send();
  if (response.status === 401 && !path.startsWith("auth/")) {
    try {
      if (before === generation) {
        refreshing ??= api("auth/reissue", "POST")
          .then(() => { generation++; })
          .finally(() => { refreshing = undefined; });
        await refreshing;
      }
      response = await send();
      if (response.status === 401) throw new ApiError("로그인이 필요합니다.", 401);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && !["/", "/login"].includes(window.location.pathname)) {
        clearResourceCache();
        window.location.replace("/login");
      }
      throw error;
    }
  }
  const payload = await response.json().catch(() => null);
  if (response.ok && ![202, 204].includes(response.status) && payload === null) {
    throw new ApiError("서버 응답을 확인할 수 없습니다.", 502);
  }
  if (!response.ok || payload?.status === "error") {
    const message = payload?.msg || payload?.message || "요청을 처리하지 못했습니다.";
    if (response.status === 401 && (path === "auth/signup" || path === "auth/password/reset")) {
      throw new ApiError(path === "auth/signup" ? "회원가입 인증을 완료하지 못했어요. 인증코드를 다시 확인해 주세요."
        : "비밀번호 변경 인증을 완료하지 못했어요. 인증코드를 다시 확인해 주세요.", 401);
    }
    const generic = /^서버 요청 실패\s*\(\d+\)$/.test(message) || !message ||
      (!translations[message] && /^[\x20-\x7e]+$/.test(message));
    const friendly = generic
      ? (response.status === 409 ? "현재 상태가 변경되어 처리할 수 없어요. 화면을 새로고침해 주세요."
        : response.status >= 500 ? "서버에 문제가 발생했어요. 잠시 후 다시 시도해 주세요."
        : "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.") : translations[message] ?? message;
    throw new ApiError(response.status === 403 ? "이 기능을 이용할 권한이 없어요." : friendly, response.status);
  }
  return payload as T;
}
