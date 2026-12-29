// Every Korean sentence in the app needs a Japanese one, and only t() may put it on screen.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { build } from "esbuild";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname;
const bundle = await build({ stdin: { contents: 'export * from "./app/lib/translate"; export * from "./app/lib/ja";', resolveDir: root },
  bundle: true, format: "esm", write: false });
const { translate, ja, jaPatterns } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"));

const korean = /[가-힣]/;
// Not shown as they are: parts of numbers and names covered by jaPatterns, words searched for in a message,
// and report text that Korean administrators read.
const parts = new Set(["우산 #", "두더지 ", "년 ", "월 ", "일", "시간", "분", "불러오는 중", "인증코드", " 분실"]);
const templates = [/^`서버 요청 실패/, /^`\[고장·빈 칸 신고\]/];

test("every Korean sentence has a Japanese translation", async () => {
  const missing = [];
  for (const file of await readdir(root + "app", { recursive: true })) {
    if (!/\.tsx?$/.test(file) || /^design-preview|signup-policies|lib\/ja\.ts$/.test(file.replaceAll("\\", "/"))) continue;
    const source = ts.createSourceFile(file, await readFile(root + "app/" + file, "utf8"), ts.ScriptTarget.Latest, true,
      file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = node => {
      const text = node.getText(source);
      if (ts.isJsxText(node) && korean.test(text) && text.trim() !== "한국어") missing.push(`${file}: outside t(): ${text.trim()}`);
      if (ts.isTemplateExpression(node) && korean.test(text) && !templates.some(known => known.test(text))) missing.push(`${file}: use t() values: ${text}`);
      if (ts.isStringLiteralLike(node) && korean.test(node.text) && !parts.has(node.text) &&
        !Object.hasOwn(ja, node.text) && !jaPatterns.some(([pattern]) => pattern.test(node.text))) missing.push(`${file}: ${node.text}`);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(missing, []);
});

test("Japanese text keeps every value and has no Korean left", () => {
  const slots = text => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [source, target] of Object.entries(ja)) {
    assert.deepEqual(slots(target), slots(source), source);
    assert.doesNotMatch(target, korean, source);
  }
});

test("numbers and names are translated, people's own words are not", () => {
  const t = (text, values) => translate("ja", text, values);
  assert.equal(t("{device}을 대여하시겠어요?", { device: "우산 #03" }), "傘 #03を借りますか？");
  assert.equal(t("대여 기간 {time}", { time: "6일 23시간 5분" }), "貸出期間 6日23時間5分");
  assert.equal(t("2026년 12월 29일"), "2026年12月29日");
  assert.equal(t("3번 칸이 관리자(a@b.c)에 의해 잠겼습니다. 사유: ETC"), "3番のロッカーが管理者（a@b.c）によってロックされました。理由: ETC");
  assert.equal(t("손잡이 교체 중"), "손잡이 교체 중");
  assert.equal(t("constructor"), "constructor");
  assert.equal(translate("ko", "{device}을 대여하시겠어요?", { device: "우산 #03" }), "우산 #03을 대여하시겠어요?");
});
