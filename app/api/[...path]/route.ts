import { proxyBackend } from "../_backend";

// Only expose the HTTP methods and resources used by the web client.
const endpoints = {
  GET: ["profile", "weather", "umbrella", "umbrella/me", "umbrella/slots", "umbrella/loss-reports/me",
    "inquiry/me", "alarm", "admin/inquiry", "admin/umbrella/events", "admin/rentals/overdue",
    "admin/umbrella/loss-reports"],
  POST: ["alarm/push-tokens", "auth/email/signup-code", "auth/email/password-reset-code", "auth/password/reset",
    "auth/logout", "auth/reissue", "inquiry", "umbrella/rental", "umbrella/return",
    "umbrella/slots/:id/lock", "umbrella/loss-reports", "admin/message", "admin/rentals/:id/remind",
    "admin/students/sync"],
  PATCH: ["profile/notifications", "alarm/:id/read", "alarm/read", "admin/lock/all", "admin/release",
    "admin/inquiry/complete", "admin/rentals/:id/overdue", "admin/umbrella/loss-reports/:id"],
  PUT: ["admin/inquiry/:id/answer"],
  DELETE: ["alarm/read", "alarm/push-tokens", "auth/account"],
};

async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const method = request.method as keyof typeof endpoints;
  const key = path.map(part => /^[1-9]\d*$/.test(part) ? ":id" : part).join("/");
  if (!path.every(part => /^[a-z-]+$|^[1-9]\d*$/.test(part)) || !endpoints[method]?.includes(key)) {
    return Response.json({ msg: "지원하지 않는 요청입니다." }, { status: 404 });
  }

  let target = "/" + path.join("/");
  if (method === "GET" && key === "admin/umbrella/loss-reports") {
    const categories = new URL(request.url).searchParams.getAll("category");
    if (categories.length > 1 || categories.some(value => !["UMBRELLA", "KEY"].includes(value))) {
      return Response.json({ msg: "분실 유형을 확인해 주세요." }, { status: 400 });
    }
    if (categories.length) target += "?category=" + categories[0];
  }
  const noBody = method === "GET" || (method === "PATCH" && key.startsWith("alarm/")) ||
    (method === "DELETE" && key === "alarm/read") || key === "admin/students/sync" ||
    key === "auth/reissue" || key === "auth/logout" || key.endsWith("/remind");
  const body = noBody ? undefined : await request.json().catch(() => null);
  if (!noBody && (!body || typeof body !== "object" || Array.isArray(body) ||
      !request.headers.get("content-type")?.startsWith("application/json"))) {
    return Response.json({ msg: "입력 내용을 확인해 주세요." }, { status: 400 });
  }
  if (key === "admin/release") {
    if (!Number.isSafeInteger(body.deviceId) || body.deviceId < 1 || new URL(request.url).searchParams.has("deviceId")) {
      return Response.json({ msg: "관리를 해제할 칸 번호를 하나만 지정해 주세요." }, { status: 400 });
    }
    return proxyBackend(target, { method, body: { deviceId: body.deviceId } });
  }
  return proxyBackend(target, { method, body });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
