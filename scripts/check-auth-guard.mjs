import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import ts from "typescript";

const TARGET_ROOT = "admin/src";
const GUARD_MODULE_DIR = "@/server/contexts/auth/presentation/loaders";

const GUARDS = {
  requireRole: { module: `${GUARD_MODULE_DIR}/require-role`, isAsync: true, returnsRejection: false },
  requireResearchFundWriter: {
    module: `${GUARD_MODULE_DIR}/require-research-fund-writer`,
    isAsync: true,
    returnsRejection: false,
  },
  requirePoliticalFundWriter: {
    module: `${GUARD_MODULE_DIR}/require-political-fund-writer`,
    isAsync: true,
    returnsRejection: false,
  },
  requirePoliticalFundWriterOfTransactions: {
    module: `${GUARD_MODULE_DIR}/require-political-fund-writer`,
    isAsync: true,
    returnsRejection: false,
  },
  requirePoliticalFundWriterOfBalanceSnapshot: {
    module: `${GUARD_MODULE_DIR}/require-political-fund-writer`,
    isAsync: true,
    returnsRejection: false,
  },
  requirePoliticalFundWriterOfReportProfile: {
    module: `${GUARD_MODULE_DIR}/require-political-fund-writer`,
    isAsync: true,
    returnsRejection: false,
  },
  requireRolePage: {
    module: `${GUARD_MODULE_DIR}/require-role-page`,
    isAsync: true,
    returnsRejection: false,
  },
  requireRoleResponse: {
    module: `${GUARD_MODULE_DIR}/require-role-response`,
    isAsync: true,
    returnsRejection: true,
  },
  requireCronResponse: {
    module: `${GUARD_MODULE_DIR}/require-cron-response`,
    isAsync: false,
    returnsRejection: true,
  },
};

const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

const AUTH_ACTIONS = "admin/src/server/contexts/auth/presentation/actions";

export const ENTRIES_WITHOUT_GUARD = {
  [`${AUTH_ACTIONS}/login.ts#loginWithPassword`]: "ログイン前の利用者が呼ぶ",
  [`${AUTH_ACTIONS}/login-with-google.ts#loginWithGoogle`]: "ログイン前の利用者が呼ぶ",
  [`${AUTH_ACTIONS}/logout.ts#logout`]:
    "自分のセッションを終えるだけで、ロールの無い利用者もログアウトできる必要がある",
  [`${AUTH_ACTIONS}/exchange-code-for-session.ts#exchangeCodeForSession`]:
    "ログインの途中で呼ばれ、Supabase が認可コードを検証する",
  [`${AUTH_ACTIONS}/complete-invite-session.ts#completeInviteSession`]:
    "招待を受け入れる途中で呼ばれ、Supabase が招待リンクのトークンを検証する",
  [`${AUTH_ACTIONS}/complete-recovery-session.ts#completeRecoverySession`]:
    "パスワードの再設定の途中で呼ばれ、Supabase が再設定リンクのトークンを検証する",
  [`${AUTH_ACTIONS}/setup-password.ts#setupPassword`]:
    "ロールが付く前の利用者も呼ぶ。Supabase のセッションの本人のパスワードだけを変える",
  [`${AUTH_ACTIONS}/request-password-reset.ts#requestPasswordReset`]:
    "ログインできない利用者が呼ぶ。再設定メールを本人のアドレスに送るだけで、結果も返さない",
  [`${AUTH_ACTIONS}/reset-password.ts#resetPassword`]:
    "ロールの無い利用者も呼ぶ。Supabase のセッションの本人のパスワードだけを変える",
  "admin/src/app/api/auth/callback/route.ts#GET":
    "ログインの途中で呼ばれ、Supabase が認可コードを検証する",
  "admin/src/app/api/queues/document-masking/route.ts#POST":
    "Vercel Queues が呼ぶ。メッセージの中身は使わず、作成待ちの書類の処理を進めるだけで、データも返さない",
  "admin/src/app/(auth)/page.tsx#default":
    "利用者自身の対象に応じて最初の画面へ移すだけで、データを出さない。requireRolePage が権限の無い利用者を戻す先なので、そのガードを呼ぶと転送が止まらなくなる",
};

const isFunctionWithBody = (node) => ts.isFunctionLike(node) && node.body !== undefined;

function hasUseServerDirective(statements) {
  for (const statement of statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) return false;
    if (statement.expression.text === "use server") return true;
  }
  return false;
}

const isInlineServerAction = (node) =>
  isFunctionWithBody(node) && ts.isBlock(node.body) && hasUseServerDirective(node.body.statements);

function importedGuards(sourceFile) {
  const guards = new Map();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      const name = (element.propertyName ?? element.name).text;
      if (Object.hasOwn(GUARDS, name) && GUARDS[name].module === statement.moduleSpecifier.text) {
        guards.set(element.name.text, GUARDS[name]);
      }
    }
  }
  return guards;
}

function isEffectiveGuardCall(node, guards) {
  if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return false;
  const guard = guards.get(node.expression.text);
  if (!guard) return false;
  if (guard.isAsync && !ts.isAwaitExpression(node.parent)) return false;
  const result = guard.isAsync ? node.parent : node;
  return !(guard.returnsRejection && ts.isExpressionStatement(result.parent));
}

const SHORT_CIRCUIT_OPERATORS = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

function childrenAlwaysEvaluated(node) {
  if (ts.isFunctionLike(node) || ts.isClassLike(node)) return [];
  if (ts.isIfStatement(node) || ts.isWhileStatement(node) || ts.isSwitchStatement(node)) {
    return [node.expression];
  }
  if (ts.isConditionalExpression(node)) return [node.condition];
  if (ts.isForOfStatement(node) || ts.isForInStatement(node)) return [node.expression];
  if (ts.isForStatement(node)) return [node.initializer, node.condition].filter(Boolean);
  if (ts.isCatchClause(node)) return [];
  if (ts.isBinaryExpression(node) && SHORT_CIRCUIT_OPERATORS.has(node.operatorToken.kind)) {
    return [node.left];
  }
  const children = [];
  ts.forEachChild(node, (child) => {
    children.push(child);
  });
  return children;
}

function callsGuard(fn, guards) {
  const visit = (node) =>
    isEffectiveGuardCall(node, guards) || childrenAlwaysEvaluated(node).some(visit);
  return visit(fn.body);
}

function unwrap(expression) {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function bindingNames(name) {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((element) =>
    ts.isBindingElement(element) ? bindingNames(element.name) : [],
  );
}

function topLevelValues(sourceFile) {
  const values = new Map();
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) {
      values.set(statement.name.text, statement);
    } else if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        if (ts.isIdentifier(name) && initializer) values.set(name.text, unwrap(initializer));
      }
    }
  }
  return values;
}

function exportedValues(sourceFile) {
  const values = topLevelValues(sourceFile);
  const resolve = (node) => (ts.isIdentifier(node) ? values.get(node.text) : node);
  const found = new Map();
  for (const statement of sourceFile.statements) {
    const modifiers = ts.canHaveModifiers(statement) ? (ts.getModifiers(statement) ?? []) : [];
    const has = (kind) => modifiers.some((modifier) => modifier.kind === kind);
    if (ts.isExportAssignment(statement)) {
      const expression = unwrap(statement.expression);
      found.set("default", { node: statement, value: resolve(expression) });
    } else if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) continue;
      if (!statement.exportClause || ts.isNamespaceExport(statement.exportClause)) {
        found.set("*", { node: statement, value: undefined });
        continue;
      }
      for (const element of statement.exportClause.elements) {
        if (element.isTypeOnly) continue;
        const local = element.propertyName ?? element.name;
        const value = statement.moduleSpecifier ? undefined : values.get(local.text);
        found.set(element.name.text, { node: element, value });
      }
    } else if (!has(ts.SyntaxKind.ExportKeyword)) {
      continue;
    } else if (ts.isFunctionDeclaration(statement) && statement.body) {
      const name = has(ts.SyntaxKind.DefaultKeyword) ? "default" : statement.name.text;
      found.set(name, { node: statement, value: statement });
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        for (const name of bindingNames(declaration.name)) {
          const value = ts.isIdentifier(declaration.name) ? values.get(name) : undefined;
          found.set(name, { node: declaration, value });
        }
      }
    }
  }
  return found;
}

function inlineActionName(node, line) {
  if (node.name) return node.name.getText();
  let parent = node.parent;
  while (ts.isParenthesizedExpression(parent) || ts.isJsxExpression(parent)) parent = parent.parent;
  if ((ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent)) && parent.name) {
    return parent.name.getText();
  }
  if (ts.isJsxAttribute(parent)) return parent.name.getText();
  return `(${line} 行目の無名のアクション)`;
}

export function isPageFile(file) {
  return (
    /^admin\/src\/app\/(.+\/)?page\.(tsx?|jsx?)$/.test(file) &&
    !file.startsWith("admin/src/app/(public)/")
  );
}

export function isRouteFile(file) {
  return /^admin\/src\/app\/(.+\/)?route\.(tsx?|jsx?)$/.test(file);
}

export function findEntries(file, source) {
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const guards = importedGuards(sourceFile);
  const entries = [];
  const seen = new Set();
  const add = (kind, name, node, value) => {
    if (value) {
      if (seen.has(value)) return;
      seen.add(value);
    }
    entries.push({
      file,
      name,
      kind,
      line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
      guarded: value !== undefined && isFunctionWithBody(value) && callsGuard(value, guards),
    });
  };

  const isActionFile = hasUseServerDirective(sourceFile.statements);
  for (const [name, { node, value }] of exportedValues(sourceFile)) {
    if (isActionFile) add("action", name, node, value);
    else if (isPageFile(file) && name === "default") add("page", name, node, value);
    else if (isRouteFile(file) && (HTTP_METHODS.has(name) || name === "*")) {
      add("route", name, node, value);
    }
  }

  const visit = (node) => {
    if (isInlineServerAction(node)) {
      const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
      add("action", inlineActionName(node, line), node, node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return entries;
}

const keyOf = (entry) => `${entry.file}#${entry.name}`;

export function evaluate(entries, exceptions) {
  const unguarded = entries.filter((entry) => !entry.guarded);
  const unguardedKeys = new Set(unguarded.map(keyOf));
  return {
    violations: unguarded.filter((entry) => !Object.hasOwn(exceptions, keyOf(entry))),
    staleExceptions: Object.keys(exceptions).filter((key) => !unguardedKeys.has(key)),
  };
}

export function checkRepository(repoRoot, exceptions = ENTRIES_WITHOUT_GUARD) {
  const entries = readdirSync(join(repoRoot, TARGET_ROOT), { recursive: true })
    .map((path) => `${TARGET_ROOT}/${path.split(sep).join("/")}`)
    .filter((file) => /\.(tsx?|jsx?|mts|mjs)$/.test(file) && !file.endsWith(".d.ts"))
    .sort()
    .flatMap((file) => findEntries(file, readFileSync(join(repoRoot, file), "utf8")));
  return { entries, ...evaluate(entries, exceptions) };
}
