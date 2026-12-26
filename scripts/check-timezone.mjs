import { dirname, join, relative, sep } from "node:path";
import ts from "typescript";

const APPS = ["admin", "webapp"];

const LOCAL_TIME_ACCESSORS = new Set([
  "getFullYear",
  "getMonth",
  "getDate",
  "getDay",
  "getHours",
  "getMinutes",
  "setFullYear",
  "setMonth",
  "setDate",
  "setHours",
  "setMinutes",
]);

const LOCALE_FORMATTERS = new Set(["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]);

export const REPLACEMENT_FOR_ACCESSOR =
  "shared/date/jst.ts の jstDateParts / currentYearInJst / todayInJst を使う（UTC のまま扱うなら getUTC* / setUTC*）";
export const REPLACEMENT_FOR_FORMATTER =
  'options に timeZone: "Asia/Tokyo" を指定する（年月日・時分の数値が欲しいなら shared/date/jst.ts の jstDateParts）';

export function isTargetFile(rel) {
  if (rel.endsWith(".d.ts")) return false;
  if (/\.(test|spec)\.tsx?$/.test(rel) || /(^|\/)tests\//.test(rel)) return false;
  return /^(admin|webapp)\/src\/.+\.tsx?$/.test(rel) || /^shared\/.+\.tsx?$/.test(rel);
}

function isDateType(checker, type) {
  const target = checker.getNonNullableType(type);
  const candidates = target.isUnion() ? target.types : [target];
  return candidates.some((candidate) => candidate.getSymbol()?.getName() === "Date");
}

function specifiesTimeZone(checker, optionsArg) {
  if (!optionsArg) return false;
  const property = checker.getTypeAtLocation(optionsArg).getProperty("timeZone");
  return property !== undefined && (property.flags & ts.SymbolFlags.Optional) === 0;
}

function isIntlDateTimeFormat(expression) {
  return (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "Intl" &&
    expression.name.text === "DateTimeFormat"
  );
}

export function findTimezoneDependentDateUsages(sourceFile, checker) {
  const found = [];
  const report = (node, replacement) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    found.push({ line: line + 1, text: node.getText(sourceFile).split("\n")[0], replacement });
  };

  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      const receiverIsDate = () => isDateType(checker, checker.getTypeAtLocation(node.expression.expression));
      if (LOCAL_TIME_ACCESSORS.has(name) && receiverIsDate()) {
        report(node, REPLACEMENT_FOR_ACCESSOR);
      } else if (
        LOCALE_FORMATTERS.has(name) &&
        receiverIsDate() &&
        !specifiesTimeZone(checker, node.arguments[1])
      ) {
        report(node, REPLACEMENT_FOR_FORMATTER);
      }
    }
    if (
      (ts.isNewExpression(node) || ts.isCallExpression(node)) &&
      isIntlDateTimeFormat(node.expression) &&
      !specifiesTimeZone(checker, node.arguments?.[1])
    ) {
      report(node, REPLACEMENT_FOR_FORMATTER);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

function loadProgram(repoRoot, app) {
  const configPath = join(repoRoot, app, "tsconfig.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, dirname(configPath));
  const rootNames = parsed.fileNames.filter((f) => !f.includes(`${sep}.next${sep}`));
  return ts.createProgram({
    rootNames,
    options: { ...parsed.options, noEmit: true, incremental: false },
  });
}

const toRel = (repoRoot, fileName) => relative(repoRoot, fileName).split(sep).join("/");

export function checkRepository(repoRoot, { apps = APPS } = {}) {
  const violations = new Map();
  const checkedFiles = new Set();
  for (const app of apps) {
    const program = loadProgram(repoRoot, app);
    const checker = program.getTypeChecker();
    for (const sourceFile of program.getSourceFiles()) {
      const rel = toRel(repoRoot, sourceFile.fileName);
      if (!isTargetFile(rel) || checkedFiles.has(rel)) continue;
      checkedFiles.add(rel);
      for (const usage of findTimezoneDependentDateUsages(sourceFile, checker)) {
        violations.set(`${rel}:${usage.line}:${usage.text}`, { file: rel, ...usage });
      }
    }
  }
  return { fileCount: checkedFiles.size, violations: [...violations.values()] };
}
