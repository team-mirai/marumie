import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";

const ADMIN_ROOT = join(__dirname, "../../../../../..");
const SRC = join(ADMIN_ROOT, "src");

const PUBLIC_ENTRIES: Record<string, string> = {
  "server/contexts/auth/presentation/actions/login.ts#loginWithPassword": "ログイン前に使う",
  "server/contexts/auth/presentation/actions/login-with-google.ts#loginWithGoogle":
    "ログイン前に使う",
  "server/contexts/auth/presentation/actions/logout.ts#logout": "ロールなしのユーザーもログアウトできる必要がある",
  "server/contexts/auth/presentation/actions/request-password-reset.ts#requestPasswordReset":
    "ログイン前に使う",
  "server/contexts/auth/presentation/actions/reset-password.ts#resetPassword":
    "パスワード再設定のリンクから、ロールを問わず使う",
  "server/contexts/auth/presentation/actions/setup-password.ts#setupPassword":
    "招待されたユーザーが初回に使う（ロール付与前でありうる）",
  "server/contexts/auth/presentation/actions/complete-invite-session.ts#completeInviteSession":
    "招待リンクからのセッション確立（ログイン前）",
  "server/contexts/auth/presentation/actions/complete-recovery-session.ts#completeRecoverySession":
    "パスワード再設定リンクからのセッション確立（ログイン前）",
  "server/contexts/auth/presentation/actions/exchange-code-for-session.ts#exchangeCodeForSession":
    "認証コードとセッションの交換（ログイン前）",
  "app/api/auth/callback/route.ts#GET": "認証のコールバック（ログイン前）",
  "app/api/cron/document-masking/route.ts#GET":
    "Vercel Cron から呼ばれる（利用者のログインはない）。最初に requireCronResponse で CRON_SECRET を確かめる",
  "app/(auth)/page.tsx#default": "ログイン直後の入口。最初の画面へ移すだけでデータを持たず、どのロールでも開ける",
};

const POLITICAL_FUND_WRITER_GUARDS = [
  "requirePoliticalFundWriter",
  "requirePoliticalFundWriterOfTransactions",
  "requirePoliticalFundWriterOfBalanceSnapshot",
] as const;

const POLITICAL_FUND_ACTIONS_OPEN_TO_ALL_ORGANIZATIONS: Record<string, string> = {
  "server/contexts/data-import/presentation/actions/preview-csv.ts#previewCsv": "保存しない",
  "server/contexts/report/presentation/actions/preview-donor-csv.ts#previewDonorCsv": "保存しない",
  "server/contexts/report/presentation/actions/suggest-counterpart.ts#suggestCounterpartAction":
    "保存しない",
  "server/contexts/report/presentation/actions/search-counterpart-address.ts#searchCounterpartAddressAction":
    "保存しない",
  "server/contexts/report/presentation/actions/create-counterpart.ts#createCounterpartAction":
    "取引先のマスタは団体をまたいで共有する",
  "server/contexts/report/presentation/actions/update-counterpart.ts#updateCounterpartAction":
    "取引先のマスタは団体をまたいで共有する",
  "server/contexts/report/presentation/actions/delete-counterpart.ts#deleteCounterpartAction":
    "取引先のマスタは団体をまたいで共有する",
  "server/contexts/report/presentation/actions/create-donor.ts#createDonorAction":
    "寄付者のマスタは団体をまたいで共有する",
  "server/contexts/report/presentation/actions/update-donor.ts#updateDonorAction":
    "寄付者のマスタは団体をまたいで共有する",
  "server/contexts/report/presentation/actions/delete-donor.ts#deleteDonorAction":
    "寄付者のマスタは団体をまたいで共有する",
  "server/contexts/shared/presentation/actions/clear-webapp-cache.ts#clearWebappCacheAction":
    "データを変えない",
  "server/contexts/shared/presentation/actions/select-admin-target.ts#selectAdminTarget":
    "閲覧する対象を選ぶだけ",
};

const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

type EntryKind = "action" | "route" | "page";

const GUARDS: Record<EntryKind, readonly string[]> = {
  action: ["requireRole", "requireResearchFundWriter", ...POLITICAL_FUND_WRITER_GUARDS],
  route: ["requireRoleResponse"],
  page: ["requireRolePage"],
};

interface Entry {
  key: string;
  kind: EntryKind;
  body: ts.Block | undefined;
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) return listSourceFiles(abs);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [abs] : [];
  });
}

function hasUseServerDirective(statements: ts.NodeArray<ts.Statement>): boolean {
  for (const statement of statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
    if (statement.expression.text === "use server") return true;
  }
  return false;
}

function isExported(node: ts.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  );
}

function isDefaultExport(node: ts.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
  );
}

type FunctionLike = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;

function blockOf(fn: FunctionLike): ts.Block | undefined {
  return fn.body && ts.isBlock(fn.body) ? fn.body : undefined;
}

function exportedFunctions(sourceFile: ts.SourceFile): { name: string; fn: FunctionLike }[] {
  const found: { name: string; fn: FunctionLike }[] = [];
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && isExported(statement)) {
      found.push({
        name: isDefaultExport(statement) ? "default" : (statement.name?.text ?? "default"),
        fn: statement,
      });
    }
    if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const decl of statement.declarationList.declarations) {
        const init = decl.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          found.push({ name: decl.name.getText(sourceFile), fn: init });
        }
      }
    }
  }
  return found;
}

function collectEntries(): Entry[] {
  const entries: Entry[] = [];

  for (const abs of listSourceFiles(SRC)) {
    const rel = relative(SRC, abs).split(sep).join("/");
    const sourceFile = ts.createSourceFile(abs, readFileSync(abs, "utf8"), ts.ScriptTarget.Latest, true);

    if (hasUseServerDirective(sourceFile.statements)) {
      for (const { name, fn } of exportedFunctions(sourceFile)) {
        entries.push({ key: `${rel}#${name}`, kind: "action", body: blockOf(fn) });
      }
    }

    const visit = (node: ts.Node) => {
      if (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
        const body = blockOf(node);
        if (body && hasUseServerDirective(body.statements)) {
          const line = sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;
          entries.push({ key: `${rel}#L${line}`, kind: "action", body });
        }
      }
      ts.forEachChild(node, visit);
    };
    if (!hasUseServerDirective(sourceFile.statements)) visit(sourceFile);

    if (/^app\/.*route\.ts$/.test(rel)) {
      for (const { name, fn } of exportedFunctions(sourceFile)) {
        if (HTTP_METHODS.has(name)) entries.push({ key: `${rel}#${name}`, kind: "route", body: blockOf(fn) });
      }
    }

    if (/^app\/\(auth\)\/(.*\/)?page\.tsx$/.test(rel)) {
      for (const { name, fn } of exportedFunctions(sourceFile)) {
        if (name === "default") entries.push({ key: `${rel}#default`, kind: "page", body: blockOf(fn) });
      }
    }
  }

  return entries;
}

function firstStatementCallsGuard(body: ts.Block | undefined, guards: readonly string[]): boolean {
  if (!body) return false;
  const first = body.statements.find(
    (s) => !(ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression)),
  );
  if (!first) return false;

  let found = false;
  const visit = (node: ts.Node) => {
    if (found) return;
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node)) return;
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && guards.includes(node.expression.text)) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(first);
  return found;
}

function firstStatementRequiresAdmin(body: ts.Block | undefined): boolean {
  if (!body) return false;
  const first = body.statements.find(
    (s) => !(ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression)),
  );
  if (!first) return false;

  let found = false;
  const visit = (node: ts.Node) => {
    if (found) return;
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node)) return;
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "requireRole" &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0]) &&
      node.arguments[0].text === "admin"
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(first);
  return found;
}

describe("ロールのガードの網羅", () => {
  const entries = collectEntries();

  it("検査対象の入口を収集できている（収集の取りこぼしで素通りしないための下限）", () => {
    expect(entries.filter((e) => e.kind === "action").length).toBeGreaterThan(50);
    expect(entries.filter((e) => e.kind === "route").length).toBeGreaterThan(5);
    expect(entries.filter((e) => e.kind === "page").length).toBeGreaterThan(30);
  });

  it("ロールを問わない入口を除き、すべてのサーバーアクション / Route Handler / ページが最初にロールのガードを通る", () => {
    const missing = entries
      .filter((entry) => !(entry.key in PUBLIC_ENTRIES))
      .filter((entry) => !firstStatementCallsGuard(entry.body, GUARDS[entry.kind]))
      .map((entry) => `${entry.kind}: ${entry.key}（${GUARDS[entry.kind].join(" / ")} を最初に呼ぶ）`);

    expect(missing).toEqual([]);
  });

  it("調査研究費のサーバーアクションは、担当の議員室だけに書き込めるガード（requireResearchFundWriter）か admin 限定のガードを最初に通る", () => {
    const writeActions = entries.filter(
      (entry) =>
        entry.kind === "action" &&
        entry.key.startsWith("server/contexts/research-fund/presentation/actions/"),
    );
    expect(writeActions.length).toBeGreaterThan(15);

    const missing = writeActions
      .filter(
        (entry) =>
          !firstStatementCallsGuard(entry.body, ["requireResearchFundWriter"]) &&
          !firstStatementRequiresAdmin(entry.body),
      )
      .map((entry) => `${entry.key}（requireResearchFundWriter を最初に呼ぶ）`);
    expect(missing).toEqual([]);
  });

  it("政治資金のサーバーアクションは、担当の政治団体だけに書き込めるガードか admin 限定のガードを最初に通る", () => {
    const writeActions = entries.filter(
      (entry) =>
        entry.kind === "action" &&
        /^(server\/contexts\/(data-import|report|shared)\/presentation\/actions\/|app\/\(auth\)\/political-organizations\/)/.test(
          entry.key,
        ) &&
        !(entry.key in POLITICAL_FUND_ACTIONS_OPEN_TO_ALL_ORGANIZATIONS),
    );
    expect(writeActions.length).toBeGreaterThan(15);

    const missing = writeActions
      .filter(
        (entry) =>
          !firstStatementCallsGuard(entry.body, [
            ...POLITICAL_FUND_WRITER_GUARDS,
            "requireResearchFundWriter",
          ]) && !firstStatementRequiresAdmin(entry.body),
      )
      .map((entry) => `${entry.key}（requirePoliticalFundWriter を最初に呼ぶ）`);
    expect(missing).toEqual([]);
  });

  it("担当を問わない政治資金のアクションの一覧に、もう存在しない入口が残っていない", () => {
    const keys = new Set(entries.map((entry) => entry.key));
    expect(
      Object.keys(POLITICAL_FUND_ACTIONS_OPEN_TO_ALL_ORGANIZATIONS).filter((key) => !keys.has(key)),
    ).toEqual([]);
  });

  it("PUBLIC_ENTRIES に、もう存在しない入口が残っていない", () => {
    const keys = new Set(entries.map((entry) => entry.key));
    expect(Object.keys(PUBLIC_ENTRIES).filter((key) => !keys.has(key))).toEqual([]);
  });
});
