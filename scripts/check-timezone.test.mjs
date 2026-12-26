import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import {
  checkRepository,
  findTimezoneDependentDateUsages,
  isTargetFile,
  REPLACEMENT_FOR_ACCESSOR,
  REPLACEMENT_FOR_FORMATTER,
} from "./check-timezone.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const workDir = mkdtempSync(join(tmpdir(), "check-timezone-"));
after(() => rmSync(workDir, { recursive: true, force: true }));

let fixtureCount = 0;
const usagesIn = (source) => {
  fixtureCount += 1;
  const fileName = join(workDir, `fixture-${fixtureCount}.ts`);
  writeFileSync(fileName, source);
  const program = ts.createProgram([fileName], {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts"],
  });
  return findTimezoneDependentDateUsages(program.getSourceFile(fileName), program.getTypeChecker());
};
const linesIn = (source) => usagesIn(source).map((usage) => usage.line);

test("admin / webapp の src と shared に、実行環境のタイムゾーンに依存する日付処理が無い", () => {
  const { fileCount, violations } = checkRepository(repoRoot);
  assert.ok(fileCount > 0, "検査対象のファイルが 1 件も見つからない（検査が空振りしている）");
  assert.deepEqual(
    violations,
    [],
    `実行環境のタイムゾーンに依存する日付処理（サーバーは UTC なので、日本時間の 0〜9 時に前日・前年になる）:\n${violations
      .map((v) => `  ${v.file}:${v.line} ${v.text}\n    → ${v.replacement}`)
      .join("\n")}`,
  );
});

test("src と shared の本番コードだけを対象にし、テスト・E2E・スクリプトは対象にしない", () => {
  assert.equal(isTargetFile("admin/src/client/lib/format.ts"), true);
  assert.equal(isTargetFile("webapp/src/app/page.tsx"), true);
  assert.equal(isTargetFile("shared/date/jst.ts"), true);
  assert.equal(isTargetFile("admin/tests/client/lib/format.test.ts"), false);
  assert.equal(isTargetFile("admin/src/client/lib/format.test.ts"), false);
  assert.equal(isTargetFile("webapp/e2e/top.spec.ts"), false);
  assert.equal(isTargetFile("admin/scripts/generate-masking-label-glyphs.ts"), false);
  assert.equal(isTargetFile("scripts/check-timezone.mjs"), false);
  assert.equal(isTargetFile("webapp/src/types/global.d.ts"), false);
});

test("Date のローカル時刻の読み書きを検出し、代わりに使う関数を示す", () => {
  const usages = usagesIn(
    [
      "const d = new Date();",
      "d.getFullYear();",
      "d.getMonth();",
      "d.getDate();",
      "d.getDay();",
      "d.getHours();",
      "d.getMinutes();",
      "d.setFullYear(2025);",
      "d.setMonth(0);",
      "d.setDate(1);",
      "d.setHours(0);",
      "d.setMinutes(0);",
      "new Date().getFullYear();",
    ].join("\n"),
  );
  assert.deepEqual(
    usages.map((usage) => usage.line),
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  );
  assert.equal(usages[0].text, "d.getFullYear()");
  assert.equal(usages[0].replacement, REPLACEMENT_FOR_ACCESSOR);
  assert.match(REPLACEMENT_FOR_ACCESSOR, /shared\/date\/jst\.ts/);
});

test("null を含みうる Date でも検出する", () => {
  assert.deepEqual(linesIn("declare const d: Date | null;\nd?.getFullYear();"), [2]);
});

test("UTC の読み書きと、Date 以外の同名メソッドは検出しない", () => {
  const source = [
    "const d = new Date();",
    "d.getUTCFullYear();",
    "d.setUTCMonth(0);",
    "d.getTime();",
    "const calendar = { getDate: () => 1, getFullYear: () => 2025 };",
    "calendar.getDate();",
    "calendar.getFullYear();",
  ].join("\n");
  assert.deepEqual(linesIn(source), []);
});

test("timeZone を指定しない日付の toLocale*String を検出する", () => {
  const usages = usagesIn(
    [
      "const d = new Date();",
      'd.toLocaleString("ja-JP");',
      'd.toLocaleDateString("ja-JP", { year: "numeric" });',
      "d.toLocaleTimeString();",
      'd.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });',
      'const options = { timeZone: "Asia/Tokyo" };',
      'd.toLocaleString("ja-JP", options);',
    ].join("\n"),
  );
  assert.deepEqual(
    usages.map((usage) => usage.line),
    [2, 3, 4],
  );
  assert.equal(usages[0].replacement, REPLACEMENT_FOR_FORMATTER);
  assert.match(REPLACEMENT_FOR_FORMATTER, /timeZone: "Asia\/Tokyo"/);
});

test("timeZone が省略できる型の options では、指定したことにならない", () => {
  const source = [
    "declare const options: Intl.DateTimeFormatOptions;",
    'new Date().toLocaleString("ja-JP", options);',
  ].join("\n");
  assert.deepEqual(linesIn(source), [2]);
});

test("数値の toLocaleString は検出しない", () => {
  assert.deepEqual(linesIn('const n = 1234;\nn.toLocaleString();\nn.toLocaleString("ja-JP");'), []);
});

test("timeZone を指定しない Intl.DateTimeFormat を検出する", () => {
  const source = [
    'new Intl.DateTimeFormat("ja-JP");',
    'new Intl.DateTimeFormat("ja-JP", { year: "numeric" });',
    'Intl.DateTimeFormat("ja-JP");',
    'new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric" });',
    'new Intl.NumberFormat("ja-JP");',
  ].join("\n");
  assert.deepEqual(linesIn(source), [1, 2, 3]);
});
