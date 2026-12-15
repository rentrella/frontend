// Build first. All requests, including email and device commands, stay on loopback.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";

const preview = process.argv.includes("--preview");
const origin = "http://127.0.0.1:3349";
const email = "s00000@gsm.hs.kr";
const password = "test123!";
const exp = Math.floor(Date.now()/1000) + 3600;
const token = role => "test." + Buffer.from(JSON.stringify({ role, exp })).toString("base64url") + ".example";
const slots = Array.from({ length: 12 }, (_, i) => ({
  deviceId: i+1, status: i === 2 ? "RENTED" : i === 3 ? "LOCKED" : "AVAILABLE",
  lockReason: i === 3 ? "BROKEN" : null, lockNote: null,
}));
const now = new Date();
const rentedAt = now.toISOString();
const dueAt = new Date(now.getTime() + 604800000).toISOString();
const student = { name: "테스트", email, registeredAt: rentedAt, grade: 2, classNumber: 1, number: 12,
  notificationsEnabled: true, rentalCount: 2 };
const alarms = [{ id: 5, type: "RETURNED", message: "우산 반납이 처리되었습니다.", createdAt: rentedAt,
  read: false, deviceId: 1, rentedAt, returnedAt: rentedAt, dueAt }];
let deviceId = null;
let last;
const backend = createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const path = req.url;
  last = { path, method: req.method, body, authorization: req.headers.authorization };
  const send = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(data === null ? undefined : JSON.stringify(data));
  };
  if (path === "/auth/login" || path === "/auth/reissue") {
    if (body.password === "invalid") return send({ message: "Invalid email or password." }, 401);
    const role = body.email?.startsWith("admin") || body.refreshToken === token("ADMIN") ? "ADMIN" : "USER";
    return send({ accessToken: token(role), refreshToken: token(role), tokenType: "Bearer", expiresIn: 3600 });
  }
  if (path === "/auth/logout") return send(null, 204);
  if (path === "/auth/signup") return send({ userId: 1, email, name: student.name });
  if (path.startsWith("/auth/")) return send(null, 202);
  if (!req.headers.authorization) return send({}, 401);
  if (path === "/profile") return send({ ...student, hasRental: !!deviceId });
  if (path === "/profile/notifications") {
    student.notificationsEnabled = body.enabled;
    return send({ notificationsEnabled: body.enabled });
  }
  if (path === "/umbrella/slots") return send(slots);
  if (path === "/umbrella/me") return send({ hasRental: !!deviceId, rentalId: deviceId ? 1 : null, deviceId,
    status: deviceId ? "RENTING" : "AVAILABLE", rentedAt: deviceId ? rentedAt : null,
    dueAt: deviceId ? dueAt : null, locked: false, totalCount: slots.length,
    availableCount: slots.filter(s => s.status === "AVAILABLE").length });
  if (path === "/umbrella/rental" || path === "/umbrella/return") {
    deviceId = path === "/umbrella/rental" ? body.deviceId : null;
    slots[body.deviceId-1].status = deviceId ? "RENTED" : "AVAILABLE";
    return send({ status: "success", msg: "명령 접수됨" });
  }
  if (path === "/weather") return send({ weather_code: 3, temperature_2m: 22 });
  if (path === "/alarm") return send(alarms);
  if (path.startsWith("/alarm/")) {
    alarms[0].read = true;
    return send(null, 204);
  }
  if (path === "/admin/umbrella") return send([{ id: 5, userId: 1, studentNumber: "2112", deviceId: 3, rentedAt, returnedAt: null }]);
  if (path === "/admin/inquiry") return send([{ id: 3, userId: 1, createdAt: rentedAt, content: "우산 칸 이용 방법이 궁금합니다.", completed: false }]);
  if (path === "/admin/students/sync") return send({ syncedCount: 2 });
  if (req.method === "GET") return send([]);
  return send({ status: "success" });
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3349"], {
  env: { ...process.env, API_BASE_URL: "http://127.0.0.1:" + backend.address().port },
  stdio: ["ignore", "pipe", "inherit"], windowsHide: true,
});
const jar = new Map();
let checks = 0;
async function check(method, path, status, body, upstream = path) {
  last = null;
  const response = await fetch(origin + "/api/" + path, {
    method, headers: { "Content-Type": "application/json", Cookie: [...jar].map(pair => pair.join("=")).join("; ") },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  assert.equal(response.status, status, path + " " + JSON.stringify(data));
  if (upstream) {
    assert.equal(last?.path, "/" + upstream);
    assert.equal(last.method, method);
    if (!path.startsWith("auth/")) assert.match(last.authorization, /^Bearer test\./);
  } else assert.equal(last, null);
  for (const cookie of response.headers.getSetCookie()) {
    const [name, value] = cookie.split(";")[0].split("=");
    if (value) {
      assert.match(cookie, /HttpOnly/i);
      jar.set(name, value);
    } else jar.delete(name);
  }
  checks++;
  return data;
}
try {
  // Never send fixtures to an unrelated process occupying the same port.
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Next.js did not start")), 20000);
    child.once("exit", () => { clearTimeout(timer); reject(new Error("Next.js exited")); });
    child.stdout.on("data", chunk => {
      process.stdout.write(chunk);
      if (chunk.toString().includes("Ready")) { clearTimeout(timer); resolve(); }
    });
  });
  await check("GET", "profile", 401, null, null);
  await check("GET", "unknown", 404, null, null);
  await check("POST", "auth/signup", 400, { email, password }, null);
  await check("POST", "auth/email/signup-code", 202, { email });
  const verificationCode = "012345";
  await check("POST", "auth/signup", 200, { email, password, verificationCode });
  assert.equal(last.body.verificationCode, verificationCode);
  await check("POST", "auth/email/password-reset-code", 202, { email });
  await check("POST", "auth/password/reset", 202, { email, newPassword: password, verificationCode });
  await check("POST", "auth/login", 401, { email, password: "invalid" });
  const session = await check("POST", "auth/login", 200, { email, password, remember: true });
  assert.deepEqual(session, { role: "USER" });
  assert.equal(jar.size, 3);
  await check("POST", "auth/reissue", 200);
  assert.match(last.body.refreshToken, /^test\./);
  assert.equal((await check("GET", "profile", 200)).role, "USER");
  for (const path of ["umbrella/me", "umbrella/slots", "weather", "alarm", "inquiry/me", "umbrella/loss-reports/me"]) await check("GET", path, 200);
  await check("POST", "umbrella/rental", 200, { deviceId: 1 });
  assert.equal((await check("GET", "umbrella/me", 200)).deviceId, 1);
  await check("POST", "umbrella/loss-reports", 200, { rentalId: 1, description: "test" });
  await check("POST", "umbrella/return", 200, { deviceId: 1 });
  assert.equal((await check("GET", "umbrella/me", 200)).hasRental, false);
  await check("POST", "umbrella/slots/2/lock", 200, { reason: "BROKEN" });
  await check("POST", "inquiry", 200, { content: "test" });
  await check("PATCH", "profile/notifications", 200, { enabled: true });
  await check("PATCH", "alarm/5/read", 204);
  await check("PATCH", "alarm/read", 204);
  await check("DELETE", "alarm/read", 204);
  alarms[0].read = false;
  await check("POST", "auth/logout", 204);
  assert.equal(jar.size, 0);
  await check("POST", "auth/login", 200, { email: "admin@example.com", password });
  assert.equal((await check("GET", "profile", 200)).role, "ADMIN");
  for (const path of ["umbrella", "umbrella/events", "rentals/overdue", "inquiry", "umbrella/loss-reports"]) await check("GET", "admin/" + path, 200);
  await check("POST", "admin/students", 200, null, "admin/students/sync");
  await check("PATCH", "admin/open", 200, { deviceId: 2 });
  assert.deepEqual(last.body, { deviceId: 2 });
  await check("PATCH", "admin/lock/umbrella", 200, { deviceId: 2, locked: false });
  assert.equal(last.body.locked, false);
  await check("PATCH", "admin/lock/all", 200, { locked: false });
  await check("PATCH", "admin/lock/user", 200, { userId: 1, endBanned: "2026-12-20" });
  assert.equal(last.body.endBanned, "2026-12-20");
  await check("POST", "admin/message", 200, { userId: 1, text: "test" });
  await check("PUT", "admin/inquiry/3/answer", 200, { content: "test" });
  await check("PATCH", "admin/inquiry/complete", 200, { id: 3 });
  await check("PATCH", "admin/umbrella/loss-reports/2", 200, { status: "RESOLVED" });
  await check("POST", "admin/rentals/2/remind", 200);
  await check("PATCH", "admin/rentals/2/overdue", 200, { note: "test" });
  await check("POST", "auth/logout", 204);
  console.log(checks + " API contract checks passed.");
  if (process.argv.includes("--ui")) {
    const { checkUI } = await import("./ui.mjs");
    await checkUI(origin);
  }
  if (preview) {
    console.log("Local mock preview at " + origin);
    await Promise.race([once(process, "SIGINT"), once(child, "exit")]);
  }
} finally {
  child.kill();
  backend.close();
}
