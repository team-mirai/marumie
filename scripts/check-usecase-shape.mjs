import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";

const SCAN_ROOTS = ["admin/src", "webapp/src"];

export const KNOWN_VIOLATIONS = {};

const USECASE_PATH = /(^|\/)application\/usecases\/[^/]+\.ts$/;

export function findUsecaseFiles(repoRoot, scanRoots = SCAN_ROOTS) {
  const found = [];

  const walk = (absDir) => {
    for (const entry of readdirSync(absDir, { withFileTypes: true })) {
      const abs = join(absDir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
        continue;
      }
      const rel = relative(repoRoot, abs).split(sep).join("/");
      if (USECASE_PATH.test(rel) && !rel.endsWith(".test.ts") && !rel.endsWith(".d.ts")) {
        found.push(rel);
      }
    }
  };

  for (const root of scanRoots) {
    const abs = join(repoRoot, root);
    if (statSync(abs, { throwIfNoEntry: false })?.isDirectory()) walk(abs);
  }
  return found.sort();
}

const memberName = (node) =>
  ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)
    ? node.name.text
    : node.name.getText(node.getSourceFile());

function publicMethodNames(cls, sourceFile) {
  const names = [];
  for (const member of cls.members) {
    if (
      !ts.isMethodDeclaration(member) &&
      !ts.isGetAccessorDeclaration(member) &&
      !ts.isSetAccessorDeclaration(member)
    ) {
      continue;
    }
    if (ts.isPrivateIdentifier(member.name)) continue;
    const modifiers = ts.getCombinedModifierFlags(member);
    if (modifiers & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) continue;
    const { line } = sourceFile.getLineAndCharacterOfPosition(member.name.getStart(sourceFile));
    names.push({ name: memberName(member), line: line + 1 });
  }
  return names;
}

export function checkUsecaseSource(filePath, sourceText) {
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);

  const classes = [];
  const visit = (node) => {
    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) classes.push(node);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  const violations = [];

  if (classes.length === 0) {
    violations.push("usecase はクラスで実装する（1 ファイル 1 クラス）");
  } else if (classes.length > 1) {
    const names = classes.map((cls) => cls.name?.text ?? "(無名クラス)").join(", ");
    violations.push(`1 ファイルに 1 クラスだけ置く（見つかったクラス: ${names}）`);
  }

  for (const cls of classes) {
    const className = cls.name?.text ?? "(無名クラス)";
    const methods = publicMethodNames(cls, sourceFile);
    const extra = methods.filter((m) => m.name !== "execute");
    if (extra.length > 0) {
      const detail = extra.map((m) => `${m.name}() (L${m.line})`).join(", ");
      violations.push(
        `${className} の public メソッドは execute だけにする（余分な public: ${detail}）`,
      );
    }
    if (!methods.some((m) => m.name === "execute")) {
      violations.push(`${className} に public な execute メソッドが無い`);
    }
  }

  return violations;
}

export function checkRepository(repoRoot, { scanRoots, knownViolations = KNOWN_VIOLATIONS } = {}) {
  const files = findUsecaseFiles(repoRoot, scanRoots);
  const violations = [];
  const violatingPaths = new Set();

  for (const file of files) {
    const messages = checkUsecaseSource(file, readFileSync(join(repoRoot, file), "utf8"));
    if (messages.length === 0) continue;
    violatingPaths.add(file);
    if (file in knownViolations) continue;
    violations.push({ file, messages });
  }

  const staleExceptions = Object.keys(knownViolations)
    .filter((file) => !violatingPaths.has(file))
    .sort();

  return { files, violations, staleExceptions };
}
