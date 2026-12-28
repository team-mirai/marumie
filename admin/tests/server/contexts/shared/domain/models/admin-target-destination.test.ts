import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import { destinationAfterSwitch } from "@/server/contexts/shared/domain/models/admin-target-destination";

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
    ["/politicians", "/politicians"],
    ["/users", "/users"],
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
    ["/political-organizations", "/political-organizations"],
    ["/political-organizations/new", "/political-organizations/new"],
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
