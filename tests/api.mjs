// Build first. All requests, including email and device commands, stay on loopback.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";

// Controller mappings from rentrella/backend, including web push registration.
const routes = (await readFile(new URL("./backend-routes.txt", import.meta.url), "utf8"))
  .trim().split(/\r?\n/).map(route => route.replace(/\{\w+\}/g, ":id"));
const covered = new Set();

const preview = process.argv.includes("--preview");
const port = process.env.TEST_PORT || "3349";
const origin = "http://127.0.0.1:" + port;
const email = "s00000@gsm.hs.kr";
const password = "test123!";
const exp = Math.floor(Date.now()/1000) + 3600;
const token = role => "test." + Buffer.from(JSON.stringify({ role, exp })).toString("base64url") + ".example";
const slots = Array.from({ length: 12 }, (_, i) => ({
  deviceId: i+1, status: i === 2 ? "RENTED" : i === 3 ? "LOCKED" : "AVAILABLE",
  lockReason: i === 3 ? "BROKEN" : null, lockNote: i === 3 ? "손잡이 교체 중" : null,
}));
const deviceHeaders = { "X-Device-Key": "test-device" };
const reports = [];
const inquiries = [];
const now = new Date();
const rentedAt = now.toISOString();
const dueAt = new Date(now.getTime() + 604800000).toISOString();
const student = { name: "테스트", email, registeredAt: rentedAt, grade: 2, classNumber: 1, number: 12,
  notificationsEnabled: true, rentalCount: 2 };
const initialAlarms = [
  { id: 5, type: "RETURNED", message: "우산 반납이 처리되었습니다.", createdAt: rentedAt,
    read: false, deviceId: 1, rentedAt, returnedAt: rentedAt, dueAt },
  { id: 6, type: "ADMIN_MESSAGE", message: "우산함 점검 안내", createdAt: rentedAt, read: false },
];
let alarms = structuredClone(initialAlarms);
const overdue = { rentalId: 2, userId: 1, studentNumber: "2112", deviceId: 3,
  rentedAt: new Date(now.getTime() - 8 * 86400000).toISOString(),
  overdueSince: new Date(now.getTime() - 86400000).toISOString(), overdueMinutes: 1440 };
let deviceId = null;
let last;
const backend = createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const path = req.url;
  last = { path, method: req.method, body, authorization: req.headers.authorization,
    deviceKey: req.headers["x-device-key"], cookie: req.headers.cookie };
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
  if (path === "/auth/account") {
    if (!req.headers.authorization) return send({ message: "Login required." }, 401);
    if (body.password !== password) return send({ message: "Invalid password." }, 401);
    return send(null, 204);
  }
  if (path === "/auth/signup") {
    if (body.verificationCode === "401000") return send({ status: "error", msg: "Authentication is required." }, 401);
    if (body.verificationCode !== "012345") return send({ msg: "Email verification code is invalid or expired." }, 400);
    return send({ userId: 1, email, name: student.name });
  }
  if (["/auth/email/signup-code", "/auth/email/password-reset-code", "/auth/password/reset"].includes(path)) return send(null, 202);
  if (path.startsWith("/api/commands/")) {
    if (last.deviceKey !== deviceHeaders["X-Device-Key"]) return send({}, 401);
    if (path === "/api/commands/latest?deviceId=1") return send({ hasCommand: true, commandId: 7, type: "RENT" });
    if (path === "/api/commands/7/complete") return send({ status: "success", msg: "상태 업데이트 완료" });
    return send({}, 404);
  }
  if (!req.headers.authorization) return send({}, 401);
  const admin = req.headers.authorization === "Bearer " + token("ADMIN");
  if (!admin && (path.startsWith("/admin/") || path.endsWith("/lock"))) return send({}, 403);
  if (path === "/profile") return send({ ...student, hasRental: !!deviceId });
  if (path === "/profile/notifications") {
    student.notificationsEnabled = body.enabled;
    return send({ notificationsEnabled: body.enabled });
  }
  if (path === "/umbrella") {
    const deviceIds = slots.filter(s => s.status === "AVAILABLE" && !s.managed).map(s => s.deviceId);
    return send({ count: deviceIds.length, deviceIds });
  }
  if (path === "/umbrella/slots") return send(slots.map(slot => {
    const mine = slot.deviceId === deviceId;
    const late = admin && slot.deviceId === overdue.deviceId;
    const rentalStatus = slot.status !== "RENTED" && !slot.lockedDuringRental ? null : late ? "OVERDUE" : mine ? "RENTED_BY_ME" : "RENTED_BY_OTHER";
    const rentalMessage = !rentalStatus ? null : late ? "반납 기한이 지났습니다." : mine ? "내가 대여 중입니다." : "다른 사용자가 대여 중입니다.";
    return { ...slot, managed: !!slot.managed, rentalStatus, rentalMessage,
      status: slot.managed && slot.status === "AVAILABLE" ? "LOCKED" : slot.status,
      message: slot.managed ? "관리자가 관리 중인 칸이에요"
        : slot.status === "LOCKED" ? slot.lockNote || "잠김" : rentalMessage ?? "대여 가능합니다." };
  }));
  const lock = path.match(/^\/umbrella\/slots\/(\d+)\/lock$/);
  if (lock) {
    const slot = slots[Number(lock[1]) - 1];
    if (!slot || slot.status === "LOCKED" || !body.reason || body.reason === "ALL_LOCKED") return send({}, 400);
    return send(Object.assign(slot, { lockedDuringRental: slot.status === "RENTED", status: "LOCKED", lockReason: body.reason, lockNote: body.note }));
  }
  if (path === "/umbrella/me") return send({ hasRental: !!deviceId, rentalId: deviceId ? 1 : null, deviceId,
    status: deviceId ? "RENTING" : "AVAILABLE", rentedAt: deviceId ? rentedAt : null,
    dueAt: deviceId ? dueAt : null, locked: false, totalCount: slots.length,
    unavailableReason: deviceId && slots[deviceId - 1].lockedDuringRental ? "SLOT_LOCKED" : null,
    availableCount: slots.filter(s => s.status === "AVAILABLE" && !s.managed).length });
  if (path === "/umbrella/rental" || path === "/umbrella/return") {
    if (slots[body.deviceId - 1].managed) return send({ msg: "관리자가 관리 중인 칸입니다." }, 409);
    if (slots[body.deviceId - 1].status === "LOCKED") return send({ msg: "관리자가 칸을 잠갔습니다." }, 409);
    deviceId = path === "/umbrella/rental" ? body.deviceId : null;
    slots[body.deviceId-1].status = deviceId ? "RENTED" : "AVAILABLE";
    return send({ status: "success", msg: "명령 접수됨" });
  }
  if (path === "/weather") return send({ weather_code: 3, temperature_2m: 22, precipitation: 0 });
  if (path === "/inquiry") {
    const item = { id: inquiries.length + 3, userId: 1, createdAt: rentedAt, content: body.content, completed: false };
    inquiries.push(item);
    return send(item);
  }
  if (path === "/inquiry/me" || path === "/admin/inquiry") return send(inquiries);
  if (path === "/umbrella/loss-reports") {
    if (!deviceId || body.rentalId !== 1 || !body.description || !["KEY", "UMBRELLA"].includes(body.category)) return send({}, 400);
    if (reports.some(item => item.category === body.category && item.status !== "RESOLVED")) return send({}, 409);
    const item = { id: reports.length + 1, userId: 1, deviceId, ...body, status: "OPEN", createdAt: rentedAt };
    reports.push(item);
    return send(item, 201);
  }
  if (path === "/umbrella/loss-reports/me") return send(reports);
  const url = new URL(path, origin);
  if (url.pathname === "/admin/umbrella/loss-reports") {
    const category = url.searchParams.get("category");
    return send(reports.filter(r => !category || r.category === category)
      .map(r => ({ ...r, reporter: { name: student.name, email, studentNumber: "2112" } })));
  }
  if (path.startsWith("/admin/umbrella/loss-reports/")) {
    const item = reports.find(r => r.id === Number(path.split("/").pop()));
    if (!item || item.status === "RESOLVED") return send({}, 409);
    if (!["IN_PROGRESS", "RESOLVED"].includes(body.status) || (body.status === "RESOLVED" && !body.note?.trim())) return send({}, 400);
    return send(Object.assign(item, { status: body.status, resolutionNote: body.note,
      resolvedAt: body.status === "RESOLVED" ? rentedAt : null }));
  }
  if (path === "/alarm") return send(alarms);
  if (path === "/alarm/push-tokens") return body.token ? send(null, 204) : send({}, 400);
  const alarmId = path.match(/^\/alarm\/(\d+)\/read$/)?.[1];
  if (path === "/alarm/read" || alarmId) {
    if (req.method === "DELETE") alarms = alarms.filter(a => !a.read);
    else for (const alarm of alarms) if (path === "/alarm/read" || alarm.id === Number(alarmId)) alarm.read = true;
    return send(null, 204);
  }
  const thirdSlotRented = slots[2].status === "RENTED" || slots[2].lockedDuringRental;
  if (path === "/admin/umbrella") return send([{ id: overdue.rentalId, userId: 1, studentNumber: "2112",
    deviceId: 3, rentedAt: overdue.rentedAt, returnedAt: thirdSlotRented ? null : now.toISOString(), rentalMinutes: 11520 }]);
  if (path === "/admin/umbrella/events") return send([{ logId: 1, userId: 1, deviceId: 3, status: "BORROW", createdAt: overdue.rentedAt }]);
  if (path === "/admin/rentals/overdue") return send(thirdSlotRented ? [overdue] : []);
  if (path === "/admin/rentals/2/overdue") return send(Object.assign(overdue, { reviewNote: body.note, reviewedAt: rentedAt }));
  if (path === "/admin/inquiry/3/answer") return send(Object.assign(inquiries[0], { answer: body.content, answeredAt: rentedAt }));
  if (path === "/admin/inquiry/complete") {
    const inquiry = inquiries.find(item => item.id === body.id);
    if (!inquiry) return send({}, 400);
    inquiry.completed = true;
    return send({ status: "success" });
  }
  if (path === "/admin/students" && req.method === "GET") return send([
    { userId: 27, studentNumber: "1203", name: "김하늘", registered: true },
    { userId: 1, studentNumber: "2112", name: student.name, registered: true },
    { userId: 42, studentNumber: "3104", name: "김하늘", registered: false },
  ]);
  if (path === "/admin/students/sync") return send({ syncedCount: 2 });
  if (path === "/admin/message" || path === "/admin/rentals/2/remind") return send(null, 202);
  if (path === "/admin/lock/umbrella") {
    const slot = slots[body.deviceId - 1];
    const rented = slot.status === "RENTED" || slot.lockedDuringRental;
    if (!body.locked && slot.status !== "LOCKED") return send({ status: "success" });
    if (!body.locked && deviceId === slot.deviceId) deviceId = null;
    Object.assign(slot, { status: body.locked ? "LOCKED" : "AVAILABLE",
      lockedDuringRental: body.locked && rented, lockReason: body.reason ?? null, lockNote: body.note ?? null });
    return send({ status: "success" });
  }
  if (path === "/admin/lock/all") {
    if (typeof body.locked !== "boolean") return send({}, 400);
    for (const slot of slots) {
      if (body.locked && slot.status !== "LOCKED") Object.assign(slot, {
        lockedDuringRental: slot.status === "RENTED", status: "LOCKED", lockReason: "ALL_LOCKED",
      });
      if (!body.locked && slot.status === "LOCKED" && deviceId === slot.deviceId) deviceId = null;
      if (!body.locked && slot.status === "LOCKED") Object.assign(slot, { status: "AVAILABLE",
        lockedDuringRental: false, lockReason: null, lockNote: null });
    }
    return send({ status: "success" });
  }
  if (["/admin/open", "/admin/close", "/admin/release"].includes(path)) {
    slots[body.deviceId - 1].managed = path !== "/admin/release";
    return send({ status: "success" });
  }
  if (path === "/admin/lock/user") return send({ status: "success" });
  return send({ msg: "Unexpected upstream request" }, 404);
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port], {
  env: { ...process.env, API_BASE_URL: "http://127.0.0.1:" + backend.address().port },
  stdio: ["ignore", "pipe", "inherit"], windowsHide: true,
});
const jar = new Map();
let checks = 0;
async function check(method, path, status, body, upstream = path, headers = {}) {
  last = null;
  const response = await fetch(origin + "/api/" + path, {
    method, headers: { "Content-Type": "application/json", Cookie: [...jar].map(pair => pair.join("=")).join("; "), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  assert.equal(response.status, status, path + " " + JSON.stringify(data));
  if (upstream) {
    assert.equal(last?.path, "/" + upstream);
    assert.equal(last.method, method);
    assert.equal(last.cookie, undefined);
    if (path.startsWith("commands/")) assert.equal(last.deviceKey, headers["X-Device-Key"]);
    else assert.equal(last.deviceKey, undefined);
    if ((path.startsWith("auth/") && path !== "auth/account") || path.startsWith("commands/")) assert.equal(last.authorization, undefined);
    else assert.match(last.authorization, /^Bearer test\./);
    if (response.ok) covered.add(method + " " + last.path.split("?")[0].replace(/\/\d+(?=\/|$)/g, "/:id"));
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
  const command = "commands/latest?deviceId=1";
  const complete = "commands/7/complete";
  await check("GET", "commands/latest?deviceId=0", 400, null, null, deviceHeaders);
  await check("GET", "commands/latest?deviceId=1&deviceId=2", 400, null, null, deviceHeaders);
  await check("GET", command, 401, null, "api/" + command, { "X-Device-Key": "bad-key" });
  assert.equal((await check("GET", command, 200, null, "api/" + command, deviceHeaders)).commandId, 7);
  await check("POST", complete, 400, { status: "error" }, null, deviceHeaders);
  await check("POST", complete, 200, { status: "done" }, "api/" + complete, deviceHeaders);
  assert.deepEqual(last.body, { status: "done" });
  await check("POST", "auth/signup", 400, { email, password }, null);
  await check("POST", "auth/email/signup-code", 202, { email });
  const verificationCode = "012345";
  await check("POST", "auth/signup", 400, { email, password, verificationCode: "001111" });
  await check("POST", "auth/signup", 401, { email, password, verificationCode: "401000" });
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
  await check("GET", command, 401, null, null);
  await check("POST", complete, 401, { status: "success" }, null);
  await check("POST", complete, 200, { status: "SUCCESS" }, "api/" + complete, deviceHeaders);
  assert.equal((await check("GET", "umbrella", 200, null, "umbrella", deviceHeaders)).count, 10);
  for (const path of ["umbrella/me", "umbrella/slots", "weather", "alarm", "inquiry/me", "umbrella/loss-reports/me"]) await check("GET", path, 200);
  await check("POST", "umbrella/rental", 200, { deviceId: 1 });
  assert.equal((await check("GET", "umbrella/me", 200)).deviceId, 1);
  for (const category of ["UMBRELLA", "KEY"]) {
    const report = await check("POST", "umbrella/loss-reports", 201, { rentalId: 1, description: "test", category });
    assert.equal(report.category, category);
  }
  const history = await check("GET", "umbrella/loss-reports/me", 200);
  assert.equal(history.length, 2);
  assert.equal(history[0].reporter, undefined);
  await check("POST", "umbrella/return", 200, { deviceId: 1 });
  assert.equal((await check("GET", "umbrella/me", 200)).hasRental, false);
  await check("POST", "umbrella/slots/2/lock", 403, { reason: "BROKEN" });
  await check("GET", "admin/umbrella/loss-reports", 403);
  await check("GET", "admin/students", 403);
  await check("PATCH", "admin/close", 403, { deviceId: 3 });
  await check("PATCH", "admin/release", 403, { deviceId: 3 });
  await check("POST", "inquiry", 200, { content: "test" });
  await check("PATCH", "profile/notifications", 200, { enabled: true });
  await check("POST", "alarm/push-tokens", 204, { token: "test-push-token" });
  assert.deepEqual(last.body, { token: "test-push-token" });
  await check("DELETE", "alarm/push-tokens", 204, { token: "test-push-token" });
  assert.deepEqual(last.body, { token: "test-push-token" });
  await check("PATCH", "alarm/5/read", 204);
  await check("PATCH", "alarm/read", 204);
  await check("DELETE", "alarm/read", 204);
  assert.equal(alarms.length, 0);
  alarms = structuredClone(initialAlarms);
  await check("POST", "auth/logout", 204);
  assert.equal(jar.size, 0);
  await check("POST", "auth/login", 200, { email: "admin@example.com", password });
  assert.equal((await check("GET", "profile", 200)).role, "ADMIN");
  for (const path of ["umbrella", "umbrella/events", "rentals/overdue", "inquiry", "umbrella/loss-reports"]) await check("GET", "admin/" + path, 200);
  await check("POST", "admin/students", 200, null, "admin/students/sync");
  const recipients = await check("GET", "admin/students", 200);
  assert.deepEqual(recipients[0], { userId: 27, studentNumber: "1203", name: "김하늘", registered: true });
  assert.equal((await check("POST", "admin/students/sync", 200)).syncedCount, 2);
  await check("PATCH", "admin/open?deviceId=2", 200, null, "admin/open");
  assert.deepEqual(last.body, { deviceId: 2 });
  await check("PATCH", "admin/open?deviceId=2&deviceId=3", 400, null, null);
  await check("PATCH", "admin/open?deviceId=2", 400, { deviceId: 3 }, null);
  await check("PATCH", "admin/open", 400, { deviceId: 0 }, null);
  await check("PATCH", "admin/open", 200, { deviceId: 2 });
  assert.deepEqual(last.body, { deviceId: 2 });
  await check("PATCH", "admin/close", 400, null, null);
  await check("PATCH", "admin/release", 400, { deviceId: 0 }, null);
  await check("PATCH", "admin/release?deviceId=1", 400, { deviceId: 2 }, null);
  assert.equal((await check("GET", "umbrella", 200)).deviceIds.includes(2), false);
  await check("POST", "umbrella/rental", 409, { deviceId: 2 });
  await check("PATCH", "admin/close", 200, { deviceId: 2 });
  assert.equal((await check("GET", "umbrella/slots", 200))[1].managed, true);
  await check("PATCH", "admin/release", 200, { deviceId: 2 });
  assert.deepEqual(last.body, { deviceId: 2 });
  assert.equal((await check("GET", "umbrella/slots", 200))[1].managed, false);
  await check("PATCH", "admin/close", 400, { deviceId: -1 }, null);
  await check("PATCH", "admin/close?deviceId=2", 400, { deviceId: 3 }, null);
  await check("PATCH", "admin/close?deviceId=3&deviceId=3", 400, null, null);
  await check("PATCH", "admin/close", 200, { deviceId: 3 });
  assert.deepEqual(last.body, { deviceId: 3 });
  await check("POST", "umbrella/slots/3/lock", 200, { reason: "MAINTENANCE", note: "점검 중" });
  const lockedRental = (await check("GET", "umbrella/slots", 200))[2];
  assert.equal(lockedRental.status, "LOCKED");
  assert.equal(lockedRental.rentalStatus, "OVERDUE");
  await check("PATCH", "admin/lock/umbrella", 200, { deviceId: 3, locked: false });
  const stillManaged = (await check("GET", "umbrella/slots", 200))[2];
  assert.equal(stillManaged.status, "LOCKED");
  assert.equal(stillManaged.rentalStatus, null);
  assert.ok((await check("GET", "admin/umbrella", 200))[0].returnedAt);
  assert.deepEqual(await check("GET", "admin/rentals/overdue", 200), []);
  assert.equal(stillManaged.managed, true);
  await check("PATCH", "admin/lock/all", 200, { locked: false });
  assert.equal((await check("GET", "umbrella/slots", 200))[2].managed, true);
  await check("POST", "umbrella/slots/4/lock", 200, { reason: "BROKEN", note: "손잡이 교체 중" });
  await check("PATCH", "admin/release", 200, { deviceId: 3 });
  await check("POST", "umbrella/slots/2/lock", 200, { reason: "BROKEN", note: "점검 중" });
  assert.equal((await check("GET", "umbrella/slots", 200))[1].message, "점검 중");
  await check("PATCH", "admin/lock/umbrella", 200, { deviceId: 2, locked: false });
  assert.equal(last.body.locked, false);
  await check("PATCH", "admin/lock/all", 200, { locked: true });
  const lockedSlots = await check("GET", "umbrella/slots", 200);
  assert.equal(lockedSlots[2].status, "LOCKED");
  assert.equal(lockedSlots[3].lockReason, "BROKEN");
  assert.equal(lockedSlots[0].lockReason, "ALL_LOCKED");
  await check("PATCH", "admin/lock/all", 200, { locked: false });
  assert.equal((await check("GET", "umbrella/slots", 200)).some(slot => slot.status === "LOCKED"), false);
  await check("POST", "umbrella/slots/4/lock", 200, { reason: "BROKEN", note: "손잡이 교체 중" });
  await check("PATCH", "admin/lock/user", 200, { userId: 1, endBanned: "2026-12-20" });
  assert.equal(last.body.endBanned, "2026-12-20");
  await check("POST", "admin/message", 202, { userId: 1, text: "test" });
  await check("PUT", "admin/inquiry/3/answer", 200, { content: "test" });
  await check("PATCH", "admin/inquiry/complete", 200, { id: 3 });
  const losses = "admin/umbrella/loss-reports";
  for (const category of ["KEY", "UMBRELLA"]) {
    const filtered = await check("GET", losses + "?category=" + category, 200);
    assert.deepEqual(filtered.map(r => r.category), [category]);
    assert.equal(filtered[0].reporter.email, email);
  }
  await check("GET", losses + "?category=OTHER", 400, null, null);
  await check("GET", losses + "?category=KEY&category=UMBRELLA", 400, null, null);
  await check("PATCH", losses + "/2", 400, { status: "OPEN" });
  await check("PATCH", losses + "/2", 200, { status: "IN_PROGRESS" });
  await check("PATCH", losses + "/2", 400, { status: "RESOLVED" });
  await check("PATCH", losses + "/2", 200, { status: "RESOLVED", note: "회수 완료" });
  await check("PATCH", losses + "/2", 409, { status: "IN_PROGRESS" });
  await check("POST", "admin/rentals/2/remind", 202);
  await check("PATCH", "admin/rentals/2/overdue", 200, { note: "test" });
  await check("POST", "auth/logout", 204);
  await check("POST", "auth/login", 200, { email, password });
  await check("DELETE", "auth/account", 401, { password: "wrong" });
  await check("DELETE", "auth/account", 204, { password });
  assert.equal(jar.size, 0);
  assert.deepEqual(covered, new Set(routes));
  console.log(checks + " API checks passed for " + covered.size + " backend routes.");
  reports.length = 0;
  inquiries.length = 0;
  overdue.reviewNote = overdue.reviewedAt = null;
  if (process.argv.includes("--ui")) {
    const rentThirdSlot = () => Object.assign(slots[2], { status: "RENTED", lockedDuringRental: false });
    rentThirdSlot();
    const { checkUI } = await import("./ui.mjs");
    await checkUI(origin, routes.filter(route => !route.includes("/api/commands/")), alarm => alarms.push(alarm), rentThirdSlot);
  }
  if (preview) {
    console.log("Local mock preview at " + origin);
    await Promise.race([once(process, "SIGINT"), once(child, "exit")]);
  }
} finally {
  child.kill();
  backend.close();
}
