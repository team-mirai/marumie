import { buildAdminTargetChoices } from "@/server/contexts/shared/domain/models/admin-target-choice";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import {
  destinationAfterSwitch,
  landingScreenOf,
  ledgerScreenToReturnTo,
  settingsScreenOf,
} from "@/server/contexts/shared/domain/models/admin-target-destination";

const book = (politicianId: string, bookId: string): AdminTarget => ({
  kind: "research-fund",
  key: `book:${bookId}`,
  name: "議員",
  year: 2026,
  politicianId,
  bookId,
  draftCount: 0,
});
const org = (organizationId: string): AdminTarget => ({
  kind: "political-organization",
  key: `org:${organizationId}:2026`,
  name: "団体",
  year: 2026,
  organizationId,
});

describe("destinationAfterSwitch", () => {
  it.each([
    ["同じ議員室の別の年度", book("3", "7")],
    ["政治団体", org("1")],
    ["未選択", null],
  ])("開く画面を指定すると、%sから替えてもその帳簿の指定した画面に移る", (_, from) => {
    const pathname = "/politicians/3/books";
    const to = book("3", "8");
    expect(destinationAfterSwitch({ pathname, from, to, open: "scan" })).toBe(
      "/politicians/3/books/8/scan",
    );
    expect(destinationAfterSwitch({ pathname, from, to, open: "entries" })).toBe(
      "/politicians/3/books/8/entries",
    );
  });

  it.each([
    ["/politicians/3/books", "/politicians/4/books"],
    ["/politicians/3/books/7/entries", "/politicians/4/books/9/entries"],
    ["/politicians/3/books/7/payees/new", "/politicians/4/books/9/payees/new"],
    ["/politicians/3/books/7/payees/55", "/politicians/4/books/9/payees"],
    ["/politicians/3/books/7/expenditure-groups/12", "/politicians/4/books/9/expenditure-groups"],
    ["/politicians/3/edit", "/politicians/4/edit"],
    ["/", "/"],
  ])("別の議員室に替えると %s から %s に移る", (pathname, expected) => {
    expect(
      destinationAfterSwitch({ pathname, from: book("3", "7"), to: book("4", "9") }),
    ).toBe(expected);
  });

  it.each([
    ["/politicians/3/books/7/payees/55", "/politicians/3/books/8/payees/55"],
    ["/politicians/3/books/7/expenditure-groups/12", "/politicians/3/books/8/expenditure-groups"],
  ])("年度だけを替えると、議員室で共通の支払先は詳細のまま、帳簿ごとの支出群は一覧に移る（%s）", (pathname, expected) => {
    expect(
      destinationAfterSwitch({ pathname, from: book("3", "7"), to: book("3", "8") }),
    ).toBe(expected);
  });

  it.each([
    ["/transactions", "/transactions"],
    ["/counterparts/5", "/counterparts/5"],
    ["/political-organizations/1", "/political-organizations/2"],
    ["/political-organizations/1/report-profile", "/political-organizations/2/report-profile?year=2026"],
  ])("別の政治団体に替えると %s から %s に移る", (pathname, expected) => {
    expect(
      destinationAfterSwitch({ pathname, from: org("1"), to: org("2") }),
    ).toBe(expected);
  });

  it("種類が変わると、調査研究費は仕訳の確認・編集、政治資金は取引一覧に移る", () => {
    expect(
      destinationAfterSwitch({ pathname: "/users", from: org("1"), to: book("4", "9") }),
    ).toBe("/politicians/4/books/9/entries");
    expect(
      destinationAfterSwitch({
        pathname: "/politicians/3/books",
        from: book("3", "7"),
        to: org("1"),
      }),
    ).toBe("/transactions");
  });

  it("選んでいる対象と違う種類の画面を見ていたら、同じ種類どうしの切り替えでも種類ごとの最初の画面に移る", () => {
    expect(
      destinationAfterSwitch({
        pathname: "/transactions",
        from: book("3", "7"),
        to: book("4", "9"),
      }),
    ).toBe("/politicians/4/books/9/entries");
    expect(
      destinationAfterSwitch({
        pathname: "/politicians/3/books",
        from: org("1"),
        to: org("2"),
      }),
    ).toBe("/transactions");
  });

  it("未選択から選ぶときは、その種類の画面を見ていればそのまま、そうでなければ種類ごとの最初の画面に移る", () => {
    const select = (pathname: string) =>
      destinationAfterSwitch({ pathname, from: null, to: org("1") });
    expect(select("/export-report")).toBe("/export-report");
    expect(select("/")).toBe("/transactions");
    expect(select("/politicians")).toBe("/transactions");
  });
});

describe("全体の管理からの移り先", () => {
  it.each([
    "/politicians",
    "/politicians/new",
    "/political-organizations",
    "/users",
    "/sync-export",
    "/research-fund-sync-import",
    "/public-receipt-regeneration",
  ])("%s で対象を選ぶと、同じ対象でも別の対象でも、その対象の最初の画面に移る", (pathname) => {
    const open = (from: AdminTarget | null, to: AdminTarget) =>
      destinationAfterSwitch({ pathname, from, to });
    expect(open(book("3", "7"), book("3", "7"))).toBe("/politicians/3/books/7/entries");
    expect(open(org("1"), book("3", "7"))).toBe("/politicians/3/books/7/entries");
    expect(open(org("1"), org("2"))).toBe("/transactions");
    expect(open(null, org("1"))).toBe("/transactions");
  });

  it("設定では、議員室はプロフィール、政治団体は団体情報に移る", () => {
    expect(settingsScreenOf(book("3", "7"))).toBe("/politicians/3/edit");
    expect(settingsScreenOf(org("1"))).toBe("/political-organizations/1");
  });
});

describe("landingScreenOf", () => {
  it("対象を選んでいれば、どの権限でもその帳簿の画面を開く", () => {
    expect(landingScreenOf(["admin"], org("1"))).toBe("/transactions");
    expect(landingScreenOf(["research_fund"], book("3", "7"))).toBe(
      "/politicians/3/books/7/entries",
    );
  });

  it("対象を選んでいなければ、管理者は全体の管理を開き、それ以外の人には対象を選んでもらう", () => {
    expect(landingScreenOf(["admin"], null)).toBe("/politicians");
    expect(landingScreenOf(["political_fund", "research_fund"], null)).toBeNull();
  });
});

describe("ledgerScreenToReturnTo", () => {
  const choices = buildAdminTargetChoices({
    targets: [book("3", "7"), org("1")],
    politiciansWithoutBook: [{ politicianId: "5", name: "議員5" }],
    currentYear: null,
    roles: ["admin"],
    assignments: { politicianIds: [], politicalOrganizationIds: [] },
  });
  const returnTo = (lastScreen: string | null, currentTarget: AdminTarget | null) =>
    ledgerScreenToReturnTo({ lastScreen, choices, currentTarget });

  it.each([
    "/transactions?page=2",
    "/politicians/5/books",
    "/political-organizations/1/report-profile?year=2025",
  ])("入る前に見ていた %s に戻る", (lastScreen) => {
    expect(returnTo(lastScreen, org("1"))).toBe(lastScreen);
  });

  it.each([
    "/politicians/99/books",
    "/politicians/3/books/8/entries",
    "/political-organizations/99?tab=1",
    "/political-organizations/3",
  ])("見ていた対象がもう無ければ（%s）、選んでいる対象の最初の画面に戻る", (lastScreen) => {
    expect(returnTo(lastScreen, org("1"))).toBe("/transactions");
    expect(returnTo(lastScreen, null)).toBeNull();
  });

  it("年度帳簿の中の画面には、その帳簿を選んでいるときだけ、絞り込みごと戻る", () => {
    const lastScreen = "/politicians/3/books/7/entries?status=draft";
    expect(returnTo(lastScreen, book("3", "7"))).toBe(lastScreen);
    expect(returnTo(lastScreen, book("3", "8"))).toBe("/politicians/3/books/8/entries");
    expect(returnTo(lastScreen, book("4", "9"))).toBe("/politicians/4/books/9/entries");
    expect(returnTo(lastScreen, org("1"))).toBe("/transactions");
    expect(returnTo(lastScreen, null)).toBeNull();
  });

  it("議員室の設定と年度帳簿の一覧には、帳簿を作り直した後も戻れる", () => {
    expect(returnTo("/politicians/3/edit", null)).toBe("/politicians/3/edit");
    expect(returnTo("/politicians/3/books", null)).toBe("/politicians/3/books");
  });

  it("選んでいる対象で中身が決まる画面には、政治団体を選んでいるときだけ戻る", () => {
    expect(returnTo("/transactions?page=2", null)).toBeNull();
    expect(returnTo("/transactions?page=2", book("3", "7"))).toBe(
      "/politicians/3/books/7/entries",
    );
  });

  it("直接開いたときは選んでいる対象の最初の画面に戻り、対象が無ければ戻り先も無い", () => {
    expect(returnTo(null, book("3", "7"))).toBe("/politicians/3/books/7/entries");
    expect(returnTo(null, null)).toBeNull();
  });
});
