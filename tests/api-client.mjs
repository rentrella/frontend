import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../app/lib/api.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { api } = await import("data:text/javascript;base64," + Buffer.from(compiled).toString("base64"));

test("concurrent reads share a request and writes discard older pending reads", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const reads = [];
  globalThis.fetch = (url, options) => {
    calls.push([url, options.method]);
    if (options.method !== "GET") return Promise.resolve(Response.json({ ok: true }));
    return new Promise(resolve => reads.push(resolve));
  };
  try {
    const first = api("profile");
    const duplicate = api("profile");
    assert.equal(first, duplicate);
    await api("profile/notifications", "PATCH", { enabled: false });
    const fresh = api("profile");
    assert.notEqual(first, fresh);
    reads[0](Response.json({ notificationsEnabled: true }));
    await first;
    assert.equal(api("profile"), fresh);
    reads[1](Response.json({ notificationsEnabled: false }));
    assert.deepEqual(await fresh, { notificationsEnabled: false });
    assert.deepEqual(calls, [["/api/profile", "GET"], ["/api/profile/notifications", "PATCH"], ["/api/profile", "GET"]]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("failed reads can be retried", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => ++calls === 1
    ? Response.json({ message: "실패했습니다." }, { status: 500 }) : Response.json({ ok: true });
  try {
    await assert.rejects(api("weather"));
    assert.deepEqual(await api("weather"), { ok: true });
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
