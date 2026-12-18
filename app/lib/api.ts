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

export async function api<T = void>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" | "PUT" = "GET",
  body?: unknown,
): Promise<T> {
  const before = generation;
  const send = () => fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => { throw new ApiError("인터넷 연결을 확인해 주세요.", 0); });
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
      const action = path === "auth/signup" ? "회원가입" : "비밀번호 변경";
      throw new ApiError(`${action} 처리 중 서버에서 인증 오류가 발생했습니다(401). 계속되면 관리자에게 문의해 주세요.`, 401);
    }
    throw new ApiError(response.status === 403 ? "이 기능을 이용할 권한이 없습니다." :
      translations[message] ?? message, response.status);
  }
  return payload as T;
}
