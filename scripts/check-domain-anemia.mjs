import { dirname, join, relative, sep } from "node:path";
import ts from "typescript";

const APPS = ["admin", "webapp"];

export const KNOWN_VIOLATIONS = {
  "unused-domain:admin/src/server/contexts/report/domain/models/donation-transaction.ts#PersonalDonationTransaction.toRow":
    "個人寄附の明細行の組み立てが、本番では同じファイルの別の箇所に重複して書かれている",
  "unused-domain:admin/src/server/contexts/report/domain/models/expense-transaction.ts#PersonnelExpenseSection.shouldOutputSheet":
    "人件費シートの出力判定が本番から呼ばれていない",
  "unused-domain:admin/src/server/contexts/report/domain/models/report-data.ts#ReportData.validate":
    "報告書データ全体の検証が本番から呼ばれず、テストだけが通っている",
  "unused-domain:admin/src/server/contexts/research-fund/domain/models/journal-posting.ts#JournalPosting.validate":
    "仕訳の貸借検証が本番から呼ばれず、テストだけが通っている",
  "unused-domain:webapp/src/server/contexts/public-finance/domain/models/monthly-aggregation.ts#isValidYearMonthFormat":
    "年月の形式検証が本番から呼ばれていない",
  "unused-domain:webapp/src/server/contexts/shared/domain/models/sankey-data.ts#SankeyData.empty":
    "空のサンキーデータの生成が本番から呼ばれていない",
  "remapped-rejection:admin/src/client/components/counterparts/AddressInput.tsx#getErrorMessage":
    "住所検索のレート制限の文言を、ドメインではなく画面が組み立てている",
};

const DOMAIN_PATH = /(^|\/)src\/server\/contexts\/[^/]+\/domain\/.+\.tsx?$/;
const isTestFile = (rel) => /\.(test|spec)\.tsx?$/.test(rel) || /(^|\/)tests\//.test(rel);
const isDeclarationFile = (rel) => rel.endsWith(".d.ts");

export function isProductionFile(rel) {
  if (isTestFile(rel) || isDeclarationFile(rel)) return false;
  return /^(admin|webapp)\/src\//.test(rel) || rel.startsWith("shared/");
}

export function isDomainFile(rel) {
  return DOMAIN_PATH.test(rel) && !isTestFile(rel) && !isDeclarationFile(rel);
}

const toRel = (repoRoot, fileName) => relative(repoRoot, fileName).split(sep).join("/");

const hasExport = (node) =>
  (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0;

const isFunctionLike = (node) =>
  node &&
  (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isMethodDeclaration(node));

const propName = (node, sourceFile) =>
  ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isPrivateIdentifier(node)
    ? node.text
    : node.getText(sourceFile);

export function collectDomainBehaviors(sourceFile) {
  const behaviors = [];
  const push = (name, nameNode, declaration) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(nameNode.getStart(sourceFile));
    behaviors.push({ name, line: line + 1, nameNode, declaration });
  };

  for (const statement of sourceFile.statements) {
    if (!hasExport(statement)) continue;

    if (ts.isFunctionDeclaration(statement) && statement.name) {
      push(statement.name.text, statement.name, statement);
      continue;
    }

    if (ts.isVariableStatement(statement)) {
      for (const decl of statement.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue;
        let init = decl.initializer;
        while (ts.isAsExpression(init) || ts.isSatisfiesExpression?.(init) || ts.isParenthesizedExpression(init)) {
          init = init.expression;
        }
        if (isFunctionLike(init)) {
          push(decl.name.text, decl.name, decl);
        } else if (ts.isObjectLiteralExpression(init)) {
          for (const prop of init.properties) {
            if (ts.isMethodDeclaration(prop) && prop.name) {
              push(`${decl.name.text}.${propName(prop.name, sourceFile)}`, prop.name, prop);
            } else if (ts.isPropertyAssignment(prop) && isFunctionLike(prop.initializer)) {
              push(`${decl.name.text}.${propName(prop.name, sourceFile)}`, prop.name, prop);
            }
          }
        }
      }
      continue;
    }

    if (ts.isClassDeclaration(statement) && statement.name) {
      for (const member of statement.members) {
        if (!ts.isMethodDeclaration(member) || !member.name) continue;
        if (ts.isPrivateIdentifier(member.name)) continue;
        const flags = ts.getCombinedModifierFlags(member);
        if (flags & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) continue;
        push(`${statement.name.text}.${propName(member.name, sourceFile)}`, member.name, member);
      }
    }
  }
  return behaviors;
}

const CODE_PATTERN = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/;

export function isRemapScope(rel) {
  if (!isProductionFile(rel)) return false;
  return /\/src\/server\/contexts\/[^/]+\/presentation\//.test(rel) || /^(admin|webapp)\/src\/(client|app)\//.test(rel);
}

export function collectDomainErrorCodes(sourceFile) {
  const codes = new Set();
  const visit = (node) => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && CODE_PATTERN.test(node.text)) {
      codes.add(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return codes;
}

const isMessageLiteral = (node) =>
  !!node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node));

function codeOf(expression, sourceFile, domainCodes) {
  if (!expression) return null;
  if ((ts.isStringLiteral(expression) || ts.isIdentifier(expression)) && domainCodes.has(expression.text)) {
    return expression.text;
  }
  if (ts.isPropertyAccessExpression(expression) && /ERROR_CODES$/.test(expression.expression.getText(sourceFile))) {
    return expression.getText(sourceFile);
  }
  return null;
}

function enclosingName(node, sourceFile) {
  for (let cur = node.parent; cur; cur = cur.parent) {
    if ((ts.isFunctionDeclaration(cur) || ts.isMethodDeclaration(cur)) && cur.name) return cur.name.getText(sourceFile);
    if (ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name)) return cur.name.text;
  }
  const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return `L${line + 1}`;
}

export function findRemappedRejections(sourceFile, domainCodes) {
  const found = [];
  const push = (node, codes) => {
    if (codes.length === 0) return;
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    found.push({ name: enclosingName(node, sourceFile), line: line + 1, codes });
  };

  const visit = (node) => {
    if (ts.isSwitchStatement(node)) {
      const codes = [];
      for (const clause of node.caseBlock.clauses) {
        if (!ts.isCaseClause(clause)) continue;
        const code = codeOf(clause.expression, sourceFile, domainCodes);
        if (!code) continue;
        const returnsLiteral = clause.statements.some(
          (s) => ts.isReturnStatement(s) && isMessageLiteral(s.expression),
        );
        if (returnsLiteral) codes.push(code);
      }
      push(node, codes);
    }
    if (ts.isObjectLiteralExpression(node)) {
      const codes = [];
      for (const prop of node.properties) {
        if (!ts.isPropertyAssignment(prop) || !isMessageLiteral(prop.initializer)) continue;
        const key = ts.isComputedPropertyName(prop.name) ? prop.name.expression : prop.name;
        const code = codeOf(key, sourceFile, domainCodes);
        if (code) codes.push(code);
      }
      push(node, codes);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

function declarationsOf(checker, symbol) {
  if (!symbol) return [];
  let target = symbol;
  if (target.flags & ts.SymbolFlags.Alias) {
    try {
      target = checker.getAliasedSymbol(target);
    } catch {
      return [];
    }
  }
  return target.declarations ?? [];
}

// why: interface 経由の呼び出しを、TypeScript の型チェッカーはクラスのメソッドではなく interface のメンバーに解決する
function implementationsOf(declaration) {
  const parent = declaration.parent;
  if (!parent || !(ts.isInterfaceDeclaration(parent) || ts.isTypeLiteralNode(parent))) return [];
  return parent.__implementedBy ?? [];
}

function linkImplementations(program, checker) {
  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    const visit = (node) => {
      if (ts.isClassDeclaration(node) && node.heritageClauses) {
        for (const clause of node.heritageClauses) {
          if (clause.token !== ts.SyntaxKind.ImplementsKeyword) continue;
          for (const typeNode of clause.types) {
            const type = checker.getTypeAtLocation(typeNode);
            for (const prop of type.getProperties()) {
              const own = node.members.find(
                (m) => m.name && !ts.isPrivateIdentifier(m.name) && propName(m.name, sourceFile) === prop.name,
              );
              if (!own) continue;
              for (const decl of prop.declarations ?? []) {
                (decl.parent.__implementedBy ??= []).push(own);
              }
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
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

function collectProductionReferences(repoRoot, program, checker) {
  const used = new Set();
  for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile) continue;
    const rel = toRel(repoRoot, sourceFile.fileName);
    if (!isProductionFile(rel)) continue;

    const visit = (node) => {
      if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
        const parent = node.parent;
        const isOwnName = parent && "name" in parent && parent.name === node && !ts.isPropertyAccessExpression(parent);
        if (!isOwnName) {
          let symbol = checker.getSymbolAtLocation(node);
          // why: TypeScript の型チェッカーは、分割代入の名前を右辺のプロパティではなく新しい変数に解決する
          if (parent && ts.isBindingElement(parent) && ts.isObjectBindingPattern(parent.parent)) {
            const objType = checker.getTypeAtLocation(parent.parent);
            const key = parent.propertyName ?? parent.name;
            if (ts.isIdentifier(key)) symbol = objType.getProperty(key.text) ?? symbol;
          }
          for (const decl of declarationsOf(checker, symbol)) {
            const isInsideOwnBody =
              decl.getSourceFile() === sourceFile && decl.pos <= node.pos && node.end <= decl.end;
            if (isInsideOwnBody) continue;
            used.add(decl);
            for (const impl of implementationsOf(decl)) used.add(impl);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return used;
}

export function checkRepository(repoRoot, { apps = APPS, knownViolations = KNOWN_VIOLATIONS } = {}) {
  const unused = new Map();
  let behaviorCount = 0;
  const domainCodes = new Set();

  for (const app of apps) {
    const program = loadProgram(repoRoot, app);
    const checker = program.getTypeChecker();
    linkImplementations(program, checker);
    const used = collectProductionReferences(repoRoot, program, checker);

    const appFiles = program
      .getSourceFiles()
      .map((sourceFile) => ({ sourceFile, rel: toRel(repoRoot, sourceFile.fileName) }))
      .filter(({ rel }) => rel.startsWith(`${app}/`));
    for (const { sourceFile, rel } of appFiles) {
      if (isDomainFile(rel)) for (const code of collectDomainErrorCodes(sourceFile)) domainCodes.add(code);
    }
    for (const { sourceFile, rel } of appFiles) {
      if (!isRemapScope(rel)) continue;
      for (const remap of findRemappedRejections(sourceFile, domainCodes)) {
        const key = `remapped-rejection:${rel}#${remap.name}`;
        unused.set(key, { key, file: rel, line: remap.line, name: `${remap.name}（${remap.codes.join(", ")}）` });
      }
    }

    for (const { sourceFile, rel } of appFiles) {
      if (!isDomainFile(rel)) continue;
      for (const behavior of collectDomainBehaviors(sourceFile)) {
        behaviorCount += 1;
        if (used.has(behavior.declaration)) continue;
        // why: TypeScript の型チェッカーは、変数宣言の関数やオブジェクトのメンバーを名前のノードに解決することがある
        if (used.has(behavior.nameNode)) continue;
        const key = `unused-domain:${rel}#${behavior.name}`;
        unused.set(key, { key, file: rel, line: behavior.line, name: behavior.name });
      }
    }
    domainCodes.clear();
  }

  const violations = [...unused.values()]
    .filter((v) => !(v.key in knownViolations))
    .sort((a, b) => a.key.localeCompare(b.key));
  const staleExceptions = Object.keys(knownViolations)
    .filter((key) => !unused.has(key))
    .sort();

  return { behaviorCount, violations, staleExceptions };
}
