import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  checkRepository,
  ENTRIES_WITHOUT_GUARD,
  evaluate,
  findEntries,
  isPageFile,
  isRouteFile,
} from "./check-auth-guard.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const repository = checkRepository(repoRoot);

const ACTION = "admin/src/server/contexts/x/presentation/actions/do-something.ts";
const PAGE = "admin/src/app/(auth)/things/page.tsx";
const ROUTE = "admin/src/app/api/things/route.ts";

const LOADERS = "@/server/contexts/auth/presentation/loaders";
const IMPORT_ROLE = `import { requireRole } from "${LOADERS}/require-role";`;
const IMPORT_PAGE = `import { requireRolePage } from "${LOADERS}/require-role-page";`;
const IMPORT_RESPONSE = `import { requireRoleResponse } from "${LOADERS}/require-role-response";`;
const IMPORT_CRON = `import { requireCronResponse } from "${LOADERS}/require-cron-response";`;

const guardedByName = (file, lines) =>
  Object.fromEntries(findEntries(file, lines.join("\n")).map((e) => [e.name, e.guarded]));
const actionBody = (...body) =>
  guardedByName(ACTION, [
    '"use server";',
    IMPORT_ROLE,
    "export async function act(x) {",
    ...body,
    "}",
  ]).act;

const GUIDE = [
  "それぞれの先頭で、認可のガードを呼ぶこと（admin/src/server/contexts/auth/presentation/loaders/）。",
  '  - サーバーアクション: await requireRole("political_fund" など使ってよいロール)',
  "    調研費の議員室ごとの書き込みなら await requireResearchFundWriter(politicianId)",
  "    政治団体ごとの書き込みなら await requirePoliticalFundWriter(organizationId)（取引などの ID だけを取るなら requirePoliticalFundWriterOf...）",
  "  - ページ: await requireRolePage(...)",
  "  - API の Route Handler: const rejected = await requireRoleResponse(...); if (rejected) return rejected;",
  "    Vercel Cron が呼ぶものは requireCronResponse(...)（戻り値の扱いは同じ）",
  "  条件分岐やコールバックの中で呼ぶ、await しない、*Response の戻り値を捨てる、別の関数に包んで呼ぶ場合は、呼んだとみなさない。",
  "  検査を通すために ENTRIES_WITHOUT_GUARD へ足さないこと。足してよいのは、ログイン前の利用者や外部のサービスが呼ぶなど、",
  "  ロールで守れない理由があるものだけ。",
].join("\n");

test("admin のサーバーアクション・ページ・API が認可のガードを呼んでいる", () => {
  for (const kind of ["action", "page", "route"]) {
    assert.ok(
      repository.entries.some((entry) => entry.kind === kind),
      `${kind} が 1 件も見つからない（検査が空振りしている）`,
    );
  }
  assert.deepEqual(
    repository.violations,
    [],
    `認可のガードを呼んでいないもの:\n${repository.violations
      .map((v) => `  ${v.file}:${v.line} ${v.name}`)
      .join("\n")}\n\n${GUIDE}`,
  );
});

test("不要になった例外は ENTRIES_WITHOUT_GUARD から削除されている", () => {
  assert.deepEqual(
    repository.staleExceptions,
    [],
    `対象が無くなったか、ガードを呼ぶようになった例外が残っている。scripts/check-auth-guard.mjs の ENTRIES_WITHOUT_GUARD から削除すること:\n${repository.staleExceptions
      .map((key) => `  ${key}`)
      .join("\n")}`,
  );
});

test("ENTRIES_WITHOUT_GUARD は理由付きで列挙されている", () => {
  for (const [key, reason] of Object.entries(ENTRIES_WITHOUT_GUARD)) {
    assert.ok(typeof reason === "string" && reason.length > 0, `${key} の理由が空`);
  }
});

test("例外に無い呼び忘れだけを違反にし、対象の消えた例外とガードを呼ぶようになった例外を古いとみなす", () => {
  const entry = (name, guarded) => ({ file: "a.ts", name, guarded });
  const { violations, staleExceptions } = evaluate(
    [entry("forgotten", false), entry("allowed", false), entry("fixed", true)],
    { "a.ts#allowed": "理由", "a.ts#fixed": "理由", "a.ts#removed": "理由" },
  );
  assert.deepEqual(
    violations.map((v) => v.name),
    ["forgotten"],
  );
  assert.deepEqual(staleExceptions, ["a.ts#fixed", "a.ts#removed"]);
});

test("ログイン前の画面を除くページと、API の Route Handler を対象にする", () => {
  assert.equal(isPageFile("admin/src/app/(auth)/page.tsx"), true);
  assert.equal(isPageFile("admin/src/app/new-group/x/page.tsx"), true);
  assert.equal(isPageFile("admin/src/app/(public)/login/page.tsx"), false);
  assert.equal(isPageFile("admin/src/app/(auth)/layout.tsx"), false);
  assert.equal(isRouteFile("admin/src/app/api/x/route.ts"), true);
  assert.equal(isRouteFile("webapp/src/app/api/x/route.ts"), false);
});

test("1 つのファイルの export を 1 つずつ見る", () => {
  assert.deepEqual(
    guardedByName(ACTION, [
      '"use server";',
      IMPORT_ROLE,
      "export type Input = string;",
      'export async function save() { await requireRole("admin"); }',
      "export async function remove() {}",
      'export const rename = async () => { await requireRole("admin"); };',
      "export const move = async () => {};",
      "async function local() {}",
    ]),
    { save: true, remove: false, rename: true, move: false },
  );
  assert.deepEqual(
    guardedByName(ROUTE, [
      IMPORT_RESPONSE,
      "export const maxDuration = 300;",
      "export async function GET() {",
      '  const rejected = await requireRoleResponse("admin");',
      "  if (rejected) return rejected;",
      "}",
      "export async function POST() {}",
    ]),
    { GET: true, POST: false },
  );
});

test("後からまとめて export したものと default export も見る", () => {
  assert.deepEqual(
    guardedByName(ACTION, [
      '"use server";',
      IMPORT_ROLE,
      'async function save() { await requireRole("admin"); }',
      "async function remove() {}",
      "export { save, remove as destroy };",
    ]),
    { save: true, destroy: false },
  );
  assert.deepEqual(
    guardedByName(PAGE, [
      IMPORT_PAGE,
      'async function Page() { await requireRolePage("admin"); return null; }',
      "export default Page;",
    ]),
    { default: true },
  );
  assert.deepEqual(guardedByName(PAGE, ["export default function Page() { return null; }"]), {
    default: false,
  });
});

test("中身を追えない export は、呼んでいないとみなす", () => {
  assert.deepEqual(guardedByName(ACTION, ['"use server";', 'export { save } from "@/x";']), {
    save: false,
  });
  assert.deepEqual(guardedByName(ROUTE, ['export * from "@/x";']), { "*": false });
  assert.deepEqual(guardedByName(ROUTE, ["export const { GET, POST } = createHandlers();"]), {
    GET: false,
    POST: false,
  });
});

test("関数の中に書いたサーバーアクションも、外側のページとは別に見る", () => {
  assert.deepEqual(
    guardedByName(PAGE, [
      IMPORT_PAGE,
      IMPORT_ROLE,
      "export default async function Page() {",
      '  await requireRolePage("admin");',
      '  const save = async () => { "use server"; await requireRole("admin"); };',
      '  const remove = async () => { "use server"; };',
      "  return null;",
      "}",
    ]),
    { default: true, save: true, remove: false },
  );
});

test("import しただけ・コメント・文字列は、呼んだとみなさない", () => {
  assert.equal(actionBody("return x;"), false);
  assert.equal(actionBody('// await requireRole("admin");'), false);
  assert.equal(actionBody('return "await requireRole()";'), false);
  assert.equal(actionBody("return requireRole;"), false);
});

test("必ず実行されるとは限らない呼び出しは、呼んだとみなさない", () => {
  assert.equal(actionBody('if (x) await requireRole("admin");'), false);
  assert.equal(actionBody('x && (await requireRole("admin"));'), false);
  assert.equal(actionBody('for (const y of x) await requireRole("admin");'), false);
  assert.equal(actionBody('const f = async () => { await requireRole("admin"); };'), false);
  assert.equal(actionBody('try { x(); } catch { await requireRole("admin"); }'), false);
  assert.equal(actionBody('try { await requireRole("admin"); } catch { return null; }'), true);
});

test("await しない呼び出しは、呼んだとみなさない", () => {
  assert.equal(actionBody('requireRole("admin");'), false);
  assert.equal(actionBody('const user = await requireRole("admin");'), true);
});

test("Response を返すガードは、戻り値を捨てていれば呼んだとみなさない", () => {
  const get = (importLine, body) =>
    guardedByName(ROUTE, [importLine, `export async function GET(r) { ${body} }`]).GET;
  assert.equal(get(IMPORT_RESPONSE, 'await requireRoleResponse("admin");'), false);
  assert.equal(get(IMPORT_CRON, "requireCronResponse(r);"), false);
  assert.equal(get(IMPORT_CRON, "const e = requireCronResponse(r); if (e) return e;"), true);
});

test("auth コンテキストから import した本物のガードだけを数え、別名の import は認める", () => {
  const act = (...head) =>
    guardedByName(ACTION, [
      '"use server";',
      ...head,
      "export async function act() { await guard(); }",
    ]).act;
  assert.equal(act(`import { requireRole as guard } from "${LOADERS}/require-role";`), true);
  assert.equal(act('import { requireRole as guard } from "@/somewhere/else";'), false);
  assert.equal(act("async function guard() {}"), false);
});
