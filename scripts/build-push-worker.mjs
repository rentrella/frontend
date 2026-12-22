import { build } from "esbuild";

await build({
  entryPoints: ["workers/firebase-messaging.ts"],
  outfile: "public/firebase-messaging-sw.js",
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2020",
  minify: true,
});
