import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { areaOf, checkRepository, findCommentsWithoutWhy, UNCLEANED_AREAS } from "./check-comments.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const repository = checkRepository(repoRoot);
const linesOf = (fileName, source) => findCommentsWithoutWhy(fileName, source).map((v) => v.line);

const GUIDE = [
  "コメントは原則書かない（CLAUDE.md「コメント」）。",
  "  1. まずコメントを消す。それで伝わらなければ、名前・型・関数の抽出・テストで表す",
  "  2. それでも残すなら `why:` で始める。付けてよいのは次のどちらかに当たるときだけ",
  "     - 外部（ライブラリ・API・ブラウザ・法令や様式など）に強いられた、コードから読み取れない挙動",
  "     - 今のコードを縛っている歴史的経緯（1〜2 行。あれば Issue 番号を添える）",
  "     悪い例: `// why: 一覧に表示するため`（自分たちの仕様の説明は残す理由にならない）",
  "     良い例: `// why: Vercel の関数は本文 4.5MB が上限なので、Storage に直接送る`",
  "  検査を通すためだけに `why:` を付けないこと。",
  "  ツールへの指示（biome-ignore・@ts-expect-error・@jest-environment など）とライセンス表記は `why:` なしで書ける。",
].join("\n");

test("検査対象に `why:` で始まらないコメントが無い", () => {
  assert.ok(repository.fileCount > 0, "検査対象のファイルが 1 件も見つからない（検査が空振りしている）");
  assert.deepEqual(
    repository.violations,
    [],
    `\`why:\` で始まらないコメント:\n${repository.violations
      .map((v) => `  ${v.file}:${v.line} ${v.text}`)
      .join("\n")}\n\n${GUIDE}`,
  );
});

test("コメントを消し終えた場所は UNCLEANED_AREAS から外されている", () => {
  assert.deepEqual(
    repository.staleAreas,
    [],
    `もう \`why:\` の無いコメントが無い場所が残っている。scripts/check-comments.mjs の UNCLEANED_AREAS から削除すること:\n${repository.staleAreas
      .map((area) => `  ${area}`)
      .join("\n")}`,
  );
});

test("UNCLEANED_AREAS に重複が無い", () => {
  assert.equal(new Set(UNCLEANED_AREAS).size, UNCLEANED_AREAS.length);
});

test("行コメント・ブロックコメント・JSDoc・行末のコメントを検出する", () => {
  const source = [
    "// 行コメント",
    "/* ブロック */",
    "/**",
    " * JSDoc",
    " */",
    "const a = 1; // 行末",
    "const b = 2; /* 行末のブロック */",
    "function f() {",
    "  return a;",
    "  // 閉じ括弧の前",
    "}",
  ].join("\n");
  assert.deepEqual(linesOf("x.ts", source), [1, 2, 3, 6, 7, 10]);
});

test("JSX 内のコメントを検出し、JSX のテキストの `//` は拾わない", () => {
  const source = [
    "const C = () => (",
    "  <div>",
    "    {/* JSX のコメント */}",
    "    https://example.com // テキスト /* これも */",
    "    <span",
    "      // 属性の間のコメント",
    '      id="x"',
    "    />",
    "  </div>",
    ");",
  ].join("\n");
  assert.deepEqual(linesOf("x.tsx", source), [3, 6]);
});

test("文字列・テンプレートリテラル・正規表現の `//` や `/*` を拾わない", () => {
  const source = [
    'const a = "https://example.com /* x */";',
    "const b = 'a // b';",
    "const c = `// ${a} /* ${b} */ //`;",
    "const d = /\\/\\/ a \\/\\*/g;",
    "const e = a.split(/\\/*/);",
    "const f = 1 / 2 / 3;",
  ].join("\n");
  assert.deepEqual(linesOf("x.ts", source), []);
});

test("`why:` で始まるコメントは通し、連続した行コメントは先頭だけを見る", () => {
  const source = [
    "// why: 外部 API の仕様",
    "// 2 行目は why: なしでよい",
    "const a = 1;",
    "/** why: JSDoc でもよい */",
    "/*",
    " * why: 2 行目から書き始めてもよい",
    " */",
    "const b = 2; // why: 行末でもよい",
    "",
    "// 空行で区切ると別のコメント",
    "// why: 2 行目に書いても先頭ではない",
    "const c = 3; // 1 つ目",
    "const d = 4; // コードを挟むと別のコメント",
  ].join("\n");
  assert.deepEqual(linesOf("x.ts", source), [10, 12, 13]);
});

test("ツールへの指示とライセンス表記は `why:` なしで書ける", () => {
  const source = [
    "/** @jest-environment jsdom */",
    "/// <reference types=\"node\" />",
    "// biome-ignore lint/suspicious/noExplicitAny: 外部ライブラリの型",
    "// @ts-expect-error 型定義が古い",
    "/** @type {import('next').NextConfig} */",
    "// SPDX-License-Identifier: MIT",
    "// biome-ignore lint/a: b",
    "// 指示の直後の行は別のコメントとして扱う",
  ].join("\n");
  assert.deepEqual(linesOf("x.js", source), [8]);
});

test("場所の分類", () => {
  assert.equal(areaOf("admin/src/server/contexts/report/domain/models/a.ts"), "admin/contexts/report/domain");
  assert.equal(areaOf("admin/tests/server/contexts/report/domain/models/a.test.ts"), "admin/contexts/report/domain");
  assert.equal(
    areaOf("admin/src/server/contexts/research-fund/application/usecases/a.ts"),
    "admin/contexts/research-fund（domain 以外）",
  );
  assert.equal(areaOf("admin/src/server/contexts/auth/domain/a.ts"), "admin/contexts/auth");
  assert.equal(areaOf("webapp/tests/server/contexts/public-finance/a.test.ts"), "webapp/contexts/public-finance");
  assert.equal(areaOf("admin/src/server/contexts/new-context/domain/a.ts"), "admin/contexts/new-context");
  assert.equal(areaOf("admin/src/client/components/a.tsx"), "admin/client");
  assert.equal(areaOf("admin/tests/client/lib/a.test.ts"), "admin/client");
  assert.equal(areaOf("webapp/e2e/tests/a.spec.ts"), "webapp/e2e");
  assert.equal(areaOf("admin/next.config.ts"), "admin/その他");
  assert.equal(areaOf("admin/src/proxy.ts"), "admin/その他");
  assert.equal(areaOf("shared/models/a.ts"), "shared");
  assert.equal(areaOf("prisma/seeds/a.ts"), "prisma");
  assert.equal(areaOf("scripts/check-comments.mjs"), "scripts");
});

test("新しいコンテキストは除外リストに無く、最初から検査の対象になる", () => {
  assert.ok(!UNCLEANED_AREAS.includes(areaOf("admin/src/server/contexts/new-context/domain/a.ts")));
});
