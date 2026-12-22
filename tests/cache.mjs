import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { transform } from "esbuild";

async function importTypeScript(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { code } = await transform(source, { loader: "ts", format: "esm" });
  return import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
}

const cache = await importTypeScript("../app/lib/resource-cache.ts");
const { affectedReads } = await importTypeScript("../app/lib/mutation-effects.ts");

test("mutations invalidate only dependent resources", async () => {
  globalThis.window = {};
  cache.clearResourceCache();
  let profiles = 0;
  let alarms = 0;
  const profile = async () => ++profiles;
  const alarm = async () => ++alarms;
  cache.resourceDependsOn(profile, ["profile"]);
  cache.resourceDependsOn(alarm, ["alarm"]);
  await cache.readResource(profile, 60_000);
  await cache.readResource(alarm, 60_000);
  cache.invalidateResources(affectedReads("alarm/read"));
  assert.equal(await cache.readResource(profile, 60_000), 1);
  assert.equal(await cache.readResource(alarm, 60_000), 2);
});

test("invalidated in-flight reads cannot repopulate the cache", async () => {
  cache.clearResourceCache();
  let finish;
  let calls = 0;
  const load = () => ++calls === 1 ? new Promise(resolve => { finish = resolve; }) : Promise.resolve("new");
  cache.resourceDependsOn(load, ["umbrella/me"]);
  const old = cache.readResource(load, 60_000);
  assert.equal(cache.readResource(load, 60_000), old);
  cache.invalidateResources(affectedReads("umbrella/return"));
  assert.equal(await cache.readResource(load, 60_000), "new");
  finish("old");
  await old;
  assert.equal(cache.cachedResource(load, 60_000), "new");
  cache.clearResourceCache();
  assert.equal(cache.cachedResource(load, 60_000), undefined);
});
