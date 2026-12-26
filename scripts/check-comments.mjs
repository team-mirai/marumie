import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const TARGET_ROOTS = ["admin", "webapp", "shared", "prisma", "scripts"];
const TARGET_EXTENSION = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const WHY_PREFIX = "why:";

const DIRECTIVE_PREFIXES = [
  "biome-ignore",
  "@ts-expect-error",
  "@ts-ignore",
  "@ts-nocheck",
  "@ts-check",
  "@jest-environment",
  "eslint-disable",
  "eslint-enable",
  "istanbul ignore",
  "c8 ignore",
  "v8 ignore",
  "prettier-ignore",
  "webpackIgnore",
  "turbopackIgnore",
  "/ <reference",
  "@type ",
  "@type{",
  "@satisfies",
  "@typedef",
  "@import",
  "@license",
  "@preserve",
  "Copyright",
  "SPDX-License-Identifier",
];

const isDirective = (body) => DIRECTIVE_PREFIXES.some((prefix) => body.startsWith(prefix));

function firstContentOf(commentText, kind) {
  if (kind === ts.SyntaxKind.SingleLineCommentTrivia) return commentText.slice(2).trim();
  const lines = commentText
    .slice(2, -2)
    .split("\n")
    .map((line) => line.replace(/^\s*\*+/, "").trim())
    .filter((line) => line !== "");
  return lines[0] ?? "";
}

function scriptKindOf(fileName) {
  if (/\.(tsx|jsx)$/.test(fileName)) return fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.JSX;
  if (/\.(js|mjs|cjs)$/.test(fileName)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function collectCommentRanges(sourceFile) {
  const text = sourceFile.text;
  const ranges = new Map();
  const addRanges = (found) => {
    for (const range of found ?? []) ranges.set(range.pos, range);
  };
  const visit = (node) => {
    if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return;
    const children = node.getChildren(sourceFile);
    if (children.length > 0) {
      for (const child of children) visit(child);
      return;
    }
    // why: JsxText は前置きの空白から本文までを含むので、本文中の `//` をコメントとして読んでしまう
    if (node.kind === ts.SyntaxKind.JsxText || node.kind === ts.SyntaxKind.JsxTextAllWhiteSpaces) return;
    addRanges(ts.getLeadingCommentRanges(text, node.pos));
    addRanges(ts.getTrailingCommentRanges(text, node.end));
  };
  visit(sourceFile);
  return [...ranges.values()].sort((a, b) => a.pos - b.pos);
}

export function findCommentsWithoutWhy(fileName, text) {
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, scriptKindOf(fileName));
  const lineOf = (pos) => sourceFile.getLineAndCharacterOfPosition(pos).line + 1;
  const violations = [];
  let previousLineComment = null;

  for (const range of collectCommentRanges(sourceFile)) {
    const commentText = text.slice(range.pos, range.end);
    const body = firstContentOf(commentText, range.kind);
    const isLineComment = range.kind === ts.SyntaxKind.SingleLineCommentTrivia;
    const continuesGroup =
      isLineComment &&
      previousLineComment !== null &&
      /^[ \t]*\r?\n[ \t]*$/.test(text.slice(previousLineComment.end, range.pos));
    previousLineComment = isLineComment && !isDirective(body) ? range : null;

    if (continuesGroup) continue;
    if (isDirective(body) || body.startsWith(WHY_PREFIX)) continue;
    violations.push({ line: lineOf(range.pos), text: commentText.split("\n")[0].trim() });
  }
  return violations;
}

function listTargetFiles(repoRoot) {
  return execFileSync("git", ["ls-files", "-z", "--", ...TARGET_ROOTS], { cwd: repoRoot, encoding: "utf8" })
    .split("\0")
    .filter((rel) => TARGET_EXTENSION.test(rel));
}

export function checkRepository(repoRoot) {
  const files = listTargetFiles(repoRoot);
  const violations = files.flatMap((file) =>
    findCommentsWithoutWhy(file, readFileSync(join(repoRoot, file), "utf8")).map((violation) => ({
      file,
      ...violation,
    })),
  );
  return { fileCount: files.length, violations };
}
