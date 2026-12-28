import {
  clearJournalFilterValues,
  EMPTY_JOURNAL_FILTER,
  filterJournalEntries,
  formatMonths,
  hasJournalFilter,
  journalAccountLabel,
  journalEntryIdsOf,
  type JournalFilterKey,
  journalFilterOptions,
  type JournalListFilter,
  summarizeJournalFilterValues,
  toggleJournalFilterValue,
} from "@/client/lib/research-fund-journal-filter";
import type {
  DocumentMasking,
  DocumentMaskingStatus,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import type { PayeeSummary } from "@/server/contexts/research-fund/domain/models/payee";

function entry(id: string, overrides: Partial<ReviewEntry> = {}): ReviewEntry {
  return {
    id,
    entryDate: "2026-08-01",
    description: "視察の移動",
    amount: 1200,
    accountKey: "transportation",
    note: "",
    memo: "",
    source: "scan",
    documentId: "doc",
    splitGroup: null,
    status: "draft",
    updatedAt: "2026-08-01T12:00:00.000Z",
    model: null,
    promptVersion: null,
    advancedBy: null,
    settledAt: null,
    payeeId: null,
    payeeLinkSource: null,
    receiptAbsent: false,
    receiptAbsenceReason: null,
    receiptNumber: null,
    issuer: null,
    legalCategoryOverride: null,
    ...overrides,
  };
}
const payee = (id: string, name: string, address = ""): PayeeSummary => ({
  id,
  politicianId: "1",
  name,
  postalCode: null,
  address,
  invoiceRegistrationNumber: null,
  usageCount: 1,
});
const masking = (documentId: string, status: DocumentMaskingStatus): DocumentMasking => ({
  documentId,
  status,
  error: null,
  regionCount: null,
  regions: null,
  hasMaskedVersion: status === "succeeded",
  instruction: null,
  imageVersion: "v1",
  confirmation: null,
  revision: null,
});
const context = {
  payees: [payee("p1", "日本交通株式会社"), payee("p2", "Amazon")],
  maskings: {
    failed: masking("failed", "failed"),
    succeeded: masking("succeeded", "succeeded"),
    confirmed: {
      ...masking("confirmed", "succeeded"),
      confirmation: { confirmedAt: "2026-12-28T00:00:00.000Z", confirmedBy: "foo@example.com" },
    },
    running: masking("running", "running"),
  },
};
const filterOf = (
  values: Partial<Record<JournalFilterKey, readonly string[]>>,
  rest: Partial<Pick<JournalListFilter, "status" | "query">> = {},
): JournalListFilter => ({
  ...EMPTY_JOURNAL_FILTER,
  ...rest,
  values: { ...EMPTY_JOURNAL_FILTER.values, ...values },
});
const idsOf = (targets: readonly ReviewEntry[], filter: JournalListFilter) =>
  filterJournalEntries(targets, filter, context).map((e) => e.id);
const optionsOf = (targets: readonly ReviewEntry[], key: JournalFilterKey, filter = filterOf({})) =>
  journalFilterOptions(targets, filter, context)[key];
const taxi = entry("taxi", { payeeId: "p1" });
const book = entry("book", {
  entryDate: "2026-09-10",
  description: "政策資料の購入",
  accountKey: "books-newspapers",
  payeeId: "p2",
  advancedBy: "秘書A",
});
const unconfirmed = entry("unconfirmed", { description: "不明な支出", accountKey: "needs-review" });
const grant = entry("grant", {
  description: "調査研究広報滞在費 8月分",
  accountKey: "grant-income",
  source: "grant",
  documentId: null,
  status: "approved",
});
const entries = [taxi, book, unconfirmed, grant];
const ids = (query: string) => idsOf(entries, filterOf({}, { query }));

test("一覧の科目ラベルは、支給なら「支給」、未確定なら「要確認」、それ以外は科目名", () => {
  expect(journalAccountLabel(taxi)).toBe("交通費");
  expect(journalAccountLabel(grant)).toBe("支給");
  expect(journalAccountLabel(unconfirmed)).toBe("要確認");
  expect(journalAccountLabel(entry("x", { accountKey: "unknown" }))).toBe("要確認");
});

test("検索語が空（空白だけを含む）なら絞り込まない", () => {
  expect(ids("")).toEqual(["taxi", "book", "unconfirmed", "grant"]);
  expect(ids("  ")).toEqual(["taxi", "book", "unconfirmed", "grant"]);
});

test("一覧に表示している科目名で照合する（内部のキーでは当たらない）", () => {
  expect(ids("交通")).toEqual(["taxi"]);
  expect(ids("transportation")).toEqual([]);
  expect(ids("要確認")).toEqual(["unconfirmed"]);
  expect(ids("支給")).toEqual(["grant"]);
});

test("項目（摘要）で照合する", () => {
  expect(ids("資料")).toEqual(["book"]);
  expect(ids("8月分")).toEqual(["grant"]);
});

test("支払先名で照合する。英字は大文字・小文字を区別しない", () => {
  expect(ids("日本交通")).toEqual(["taxi"]);
  expect(ids("amazon")).toEqual(["book"]);
});

test("支給の行は支払先を表示していないので、支払先では照合しない", () => {
  const grantWithPayee = { ...grant, payeeId: "p1" };
  expect(idsOf([grantWithPayee], filterOf({}, { query: "日本交通" }))).toEqual([]);
  expect(idsOf([grantWithPayee], filterOf({ payee: ["p1"] }))).toEqual([]);
  expect(optionsOf([grantWithPayee], "payee")).toEqual([]);
});

test("一致する仕訳がなければ空になる", () => {
  expect(ids("存在しない語")).toEqual([]);
});

const october = entry("october", {
  entryDate: "2026-10-05",
  amount: 1000,
  advancedBy: "秘書A",
  documentId: "failed",
});
const november = entry("november", {
  entryDate: "2026-11-05",
  amount: 2000,
  advancedBy: "秘書B",
  documentId: "succeeded",
  payeeId: "p1",
  status: "approved",
});
const december = entry("december", {
  entryDate: "2026-12-05",
  amount: 4000,
  advancedBy: "秘書A",
  settledAt: "2026-12-20",
  documentId: "running",
  payeeId: "p2",
  status: "published",
});
const missing = entry("missing", { source: "manual", documentId: null, accountKey: "printing" });
const absent = entry("absent", { source: "manual", documentId: null, receiptAbsent: true });
const absentWithDocument = entry("absent-with-document", { receiptAbsent: true });
const book2026 = [october, november, december, missing, absent, absentWithDocument, grant];

test("同じ項目で選んだ値は、どれかに当てはまれば残る", () => {
  expect(idsOf(book2026, filterOf({ month: ["10", "12"] }))).toEqual(["october", "december"]);
  expect(idsOf(book2026, filterOf({ payee: ["p1", "p2"] }))).toEqual(["november", "december"]);
});

test("項目どうし・状態・検索は、すべてを満たすものだけが残る", () => {
  const months = ["10", "11", "12"];
  expect(idsOf(book2026, filterOf({ month: months, payee: ["unset"] }))).toEqual(["october"]);
  expect(idsOf(book2026, filterOf({ month: months }, { status: "approved" }))).toEqual([
    "november",
  ]);
  expect(idsOf(book2026, filterOf({ month: months }, { query: "amazon" }))).toEqual(["december"]);
  expect(
    idsOf(book2026, filterOf({ month: months }, { status: "approved", query: "amazon" })),
  ).toEqual([]);
});

test("立替は「誰が」と「精算の状態」を別々の条件として両方満たすものを残す", () => {
  expect(idsOf(book2026, filterOf({ advancer: ["秘書A"] }))).toEqual(["october", "december"]);
  expect(idsOf(book2026, filterOf({ settlement: ["unsettled"] }))).toEqual(["october", "november"]);
  expect(idsOf(book2026, filterOf({ settlement: ["unsettled"], advancer: ["秘書A"] }))).toEqual([
    "october",
  ]);
  expect(
    idsOf(book2026, filterOf({ settlement: ["unsettled", "settled"], advancer: ["秘書A"] })),
  ).toEqual(["october", "december"]);
});

test("公開領収書は、作成状況と、書類・徴難の有無で絞り込む", () => {
  const receipt = (...values: string[]) => idsOf(book2026, filterOf({ receipt: values }));
  expect(receipt("failed")).toEqual(["october"]);
  expect(receipt("unconfirmed", "running")).toEqual(["november", "december"]);
  expect(receipt("pending")).toEqual(["absent-with-document"]);
  expect(receipt("missing")).toEqual(["missing"]);
  expect(receipt("absent")).toEqual(["absent", "absent-with-document"]);
});

test("公開領収書の「作成済み」は、確認したかどうかで「未確認」と「確認済み」に分かれる", () => {
  const targets = [
    entry("before", { documentId: "succeeded" }),
    entry("after", { documentId: "confirmed" }),
  ];
  expect(idsOf(targets, filterOf({ receipt: ["unconfirmed"] }))).toEqual(["before"]);
  expect(idsOf(targets, filterOf({ receipt: ["confirmed"] }))).toEqual(["after"]);
  expect(optionsOf(targets, "receipt").map((o) => [o.label, o.needsAction])).toEqual([
    ["未確認", true],
    ["確認済み", false],
  ]);
});

test("科目は一覧に表示している科目名で絞り込む", () => {
  expect(idsOf(book2026, filterOf({ account: ["印刷費", "支給"] }))).toEqual(["missing", "grant"]);
});

test("選択肢は帳簿にある値だけを件数付きで並べ、手を動かす必要がある値を先頭に置く", () => {
  const summary = (key: JournalFilterKey) =>
    optionsOf(book2026, key).map((o) => [o.label, o.count, o.needsAction]);
  expect(summary("month")).toEqual([
    ["8月", 4, false],
    ["10月", 1, false],
    ["11月", 1, false],
    ["12月", 1, false],
  ]);
  expect(summary("receipt")).toEqual([
    ["未確認", 1, true],
    ["失敗", 1, true],
    ["書類なし・徴難なし", 1, true],
    ["未作成", 1, false],
    ["作成中", 1, false],
    ["徴難", 2, false],
  ]);
  expect(summary("payee")).toEqual([
    ["未設定", 4, true],
    ["Amazon", 1, false],
    ["日本交通株式会社", 1, false],
  ]);
  expect(summary("settlement")).toEqual([
    ["未精算", 2, true],
    ["精算済", 1, false],
  ]);
  expect(summary("advancer")).toEqual([
    ["秘書A", 2, false],
    ["秘書B", 1, false],
  ]);
  expect(summary("account")).toEqual([
    ["支給", 1, false],
    ["交通費", 5, false],
    ["印刷費", 1, false],
  ]);
});

test("未精算の選択肢には合計額を添える", () => {
  expect(optionsOf(book2026, "settlement").map((o) => o.amount)).toEqual([3000, undefined]);
});

test("選んでいる値は、帳簿から無くなっても外せるように 0 件で残す", () => {
  expect(optionsOf([november], "payee", filterOf({ payee: ["unset"] }))).toEqual([
    { value: "unset", label: "未設定", count: 0, needsAction: true },
    { value: "p1", label: "日本交通株式会社", count: 1, needsAction: false },
  ]);
});

test("選んでいる支払先が削除・統合されても、選択肢と要約に残して外せるようにする", () => {
  const filter = filterOf({ payee: ["deleted", "p1"] });
  const options = journalFilterOptions([november], filter, context);
  expect(options.payee).toEqual([
    { value: "p1", label: "日本交通株式会社", count: 1, needsAction: false },
    { value: "deleted", label: "削除済みの支払先", count: 0, needsAction: false },
  ]);
  expect(summarizeJournalFilterValues(filter, ["payee"], options)).toBe(
    "日本交通株式会社、削除済みの支払先",
  );
});

test("同じ名前の支払先は住所で見分けられるようにする", () => {
  const payees = [payee("p1", "交通", "東京都港区"), payee("p2", "交通")];
  expect(
    journalFilterOptions([november, december], filterOf({}), { ...context, payees }).payee.map(
      (o) => o.label,
    ),
  ).toEqual(["交通（住所なし）", "交通（東京都港区）"]);
});

test("続いた月はまとめ、離れた月は並べて出す", () => {
  expect(formatMonths(["12", "10", "11"])).toBe("10〜12月");
  expect(formatMonths(["01", "03", "04"])).toBe("1月、3〜4月");
  expect(formatMonths(["09"])).toBe("9月");
  expect(formatMonths([])).toBe("");
});

test("選んだ値の要約は、同じ条件の値を「、」、別の条件を「／」でつなぐ", () => {
  const filter = filterOf({ settlement: ["unsettled"], advancer: ["秘書B", "秘書A"] });
  const options = journalFilterOptions(book2026, filter, context);
  expect(summarizeJournalFilterValues(filter, ["settlement", "advancer"], options)).toBe(
    "未精算／秘書A、秘書B",
  );
  expect(summarizeJournalFilterValues(filter, ["payee"], options)).toBe("");
});

test("値の選択は切り替えられ、項目ごとに外せて、条件の有無を状態と検索も含めて判定する", () => {
  expect(hasJournalFilter(EMPTY_JOURNAL_FILTER)).toBe(false);
  expect(hasJournalFilter(filterOf({}, { status: "draft" }))).toBe(true);
  expect(hasJournalFilter(filterOf({}, { query: "交通" }))).toBe(true);
  const one = toggleJournalFilterValue(EMPTY_JOURNAL_FILTER, "month", "10");
  const two = toggleJournalFilterValue(one, "month", "11");
  expect(two.values.month).toEqual(["10", "11"]);
  expect(hasJournalFilter(two)).toBe(true);
  expect(toggleJournalFilterValue(two, "month", "10").values.month).toEqual(["11"]);
  expect(clearJournalFilterValues(two, ["month"])).toEqual(EMPTY_JOURNAL_FILTER);
});

test("公開画面から渡された仕訳の ID だけに絞り込み、ほかの条件と組み合わせられる（#2320）", () => {
  const taxiOnly = { ...EMPTY_JOURNAL_FILTER, entryIds: ["taxi"] };
  expect(idsOf([taxi, book], taxiOnly)).toEqual(["taxi"]);
  expect(hasJournalFilter(taxiOnly)).toBe(true);
  expect(idsOf([taxi, book], { ...taxiOnly, query: "政策" })).toEqual([]);
  expect(idsOf([taxi, book], EMPTY_JOURNAL_FILTER)).toEqual(["taxi", "book"]);
});

test("URL の ids は、正しい仕訳の ID だけを重複なく読み取る", () => {
  expect(journalEntryIdsOf(undefined)).toEqual([]);
  expect(journalEntryIdsOf("")).toEqual([]);
  expect(journalEntryIdsOf("12,3,12")).toEqual(["12", "3"]);
  expect(journalEntryIdsOf("0,abc,7,-1")).toEqual(["7"]);
  expect(journalEntryIdsOf(["12", "3,12", "x"])).toEqual(["12", "3"]);
});
