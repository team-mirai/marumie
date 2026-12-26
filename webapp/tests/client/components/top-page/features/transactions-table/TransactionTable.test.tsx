import { parse } from "node-html-parser";
import { renderToStaticMarkup } from "react-dom/server";
import TransactionTable from "@/client/components/top-page/features/transactions-table/TransactionTable";
import type { DisplayTransaction } from "@/server/contexts/public-finance/domain/models/display-transaction";

function transaction(overrides: Partial<DisplayTransaction>): DisplayTransaction {
  return {
    id: "1",
    date: new Date("2026-05-10"),
    yearmonth: "2026.05",
    transactionType: "expense",
    isReversal: false,
    category: "経常経費",
    subcategory: "事務所費",
    account: "事務所費",
    categoryKey: "office-expenses",
    label: "",
    shortLabel: "事務所費",
    friendly_category: "事務所の家賃",
    absAmount: 80000,
    amount: -80000,
    ...overrides,
  };
}

const categoryHref = (categoryKey: string) =>
  `/o/sample-party/2026/transactions?categories=${categoryKey}`;

function categoryCells(html: string) {
  const cells = parse(html).querySelectorAll("tbody td");
  const sp = cells.find((cell) => cell.classNames.includes("min-[641px]:hidden"));
  const pc = cells.filter((cell) => cell.classNames.includes("min-[641px]:table-cell"))[1];
  return { sp, pc };
}

describe("TransactionTable", () => {
  it("取引日を実行環境のタイムゾーンによらず日本時間で表示する（UTC では前年の大晦日でも、日本時間の元日になる）", () => {
    const html = renderToStaticMarkup(
      <TransactionTable transactions={[transaction({ date: new Date("2025-12-31T15:00:00Z") })]} />,
    );

    expect(html).toContain("2026.1.1");
    expect(html).not.toContain("2025.12.31");
  });

  it("categoryHref を渡すと、PC・SP どちらのカテゴリーのラベルもそのカテゴリーで絞り込むリンクになる", () => {
    const html = renderToStaticMarkup(
      <TransactionTable transactions={[transaction({})]} categoryHref={categoryHref} />,
    );

    const { sp, pc } = categoryCells(html);
    for (const cell of [sp, pc]) {
      const link = cell?.querySelector("a");
      expect(link?.getAttribute("href")).toBe(
        "/o/sample-party/2026/transactions?categories=office-expenses",
      );
      expect(link?.text).toBe("事務所費");
    }
  });

  it("リンクにしてもラベルの色・枠は変わらず、ホバーでリンクだと分かる", () => {
    const plain = renderToStaticMarkup(<TransactionTable transactions={[transaction({})]} />);
    const linked = renderToStaticMarkup(
      <TransactionTable transactions={[transaction({})]} categoryHref={categoryHref} />,
    );

    const pill = (html: string) => {
      const pc = categoryCells(html).pc;
      return pc?.querySelector("a") ?? pc?.querySelector("div > div");
    };

    const before = pill(plain);
    const after = pill(linked);
    expect(before?.tagName).toBe("DIV");
    expect(after?.tagName).toBe("A");
    expect(after?.getAttribute("style")).toBe(before?.getAttribute("style"));
    expect(after?.getAttribute("class")).toBe(
      `${before?.getAttribute("class")} cursor-pointer hover:underline`,
    );
    expect(after?.querySelector("span")?.getAttribute("style")).toBe(
      before?.querySelector("span")?.getAttribute("style"),
    );
  });

  it("収入のカテゴリーも、そのカテゴリーのキーで絞り込むリンクになる", () => {
    const html = renderToStaticMarkup(
      <TransactionTable
        transactions={[
          transaction({
            transactionType: "income",
            account: "個人からの寄附",
            categoryKey: "individual-donations",
            shortLabel: "個人寄附",
            amount: 10000,
          }),
        ]}
        categoryHref={categoryHref}
      />,
    );

    expect(categoryCells(html).pc?.querySelector("a")?.getAttribute("href")).toBe(
      "/o/sample-party/2026/transactions?categories=individual-donations",
    );
  });

  it("絞り込みのキーが無い科目はリンクにしない", () => {
    const html = renderToStaticMarkup(
      <TransactionTable
        transactions={[
          transaction({ account: "未知の科目", categoryKey: "undefined", shortLabel: "不明" }),
        ]}
        categoryHref={categoryHref}
      />,
    );

    expect(parse(html).querySelectorAll("tbody a")).toHaveLength(0);
    expect(html).toContain("不明");
  });

  it("保存済みの category_key が勘定科目のキーと食い違う行はリンクにしない", () => {
    const html = renderToStaticMarkup(
      <TransactionTable
        transactions={[transaction({ categoryKey: "organizational-activities" })]}
        categoryHref={categoryHref}
      />,
    );

    expect(parse(html).querySelectorAll("tbody a")).toHaveLength(0);
    expect(html).toContain("事務所費");
  });

  it("categoryHref を渡さない表（トップページ）ではラベルをリンクにしない", () => {
    const html = renderToStaticMarkup(<TransactionTable transactions={[transaction({})]} />);

    expect(parse(html).querySelectorAll("tbody a")).toHaveLength(0);
    expect(html).toContain("事務所費");
  });

  it("支出の返金は、金額をプラス・緑で、カテゴリーのラベルは支出の白抜きのまま表示する", () => {
    const html = renderToStaticMarkup(
      <TransactionTable
        transactions={[
          transaction({ transactionType: "expense", isReversal: true, absAmount: 714, amount: 714 }),
        ]}
      />,
    );

    const amount = parse(html).querySelectorAll("tbody td").at(-1)?.querySelector("span");
    expect(amount?.text).toBe("+714 円");
    expect(amount?.getAttribute("class")).toContain("text-[#238778]");

    const pill = categoryCells(html).pc?.querySelector("div > div");
    expect(pill?.getAttribute("style")).toContain("background-color:#FFFFFF");
  });

  it("収入の返金は、金額をマイナス・赤で、カテゴリーのラベルは収入の塗りつぶしのまま表示する", () => {
    const html = renderToStaticMarkup(
      <TransactionTable
        transactions={[
          transaction({
            transactionType: "income",
            isReversal: true,
            category: "寄附",
            subcategory: "個人からの寄附",
            account: "個人からの寄附",
            categoryKey: "individual-donations",
            shortLabel: "個人寄附",
            absAmount: 3000,
            amount: -3000,
          }),
        ]}
      />,
    );

    const amount = parse(html).querySelectorAll("tbody td").at(-1)?.querySelector("span");
    expect(amount?.text).toBe("-3,000 円");
    expect(amount?.getAttribute("class")).toContain("text-[#DC2626]");

    const pill = categoryCells(html).pc?.querySelector("div > div");
    expect(pill?.getAttribute("style")).toContain("background-color:#BBF7D0");
  });

  it("0 円の行の符号は種別に合わせ、収入はプラス・支出はマイナスにする", () => {
    const signOf = (transactionType: "income" | "expense") => {
      const html = renderToStaticMarkup(
        <TransactionTable transactions={[transaction({ transactionType, absAmount: 0, amount: 0 })]} />,
      );
      const { sp } = categoryCells(html);
      return sp?.text.match(/[+-](?=0 円)/)?.[0];
    };

    expect(signOf("income")).toBe("+");
    expect(signOf("expense")).toBe("-");
  });

  it("返金・取り消しの行は、仕訳からどちらか区別できないので、PC・SP どちらのタイトルにも「返金・取消」と表示する", () => {
    const html = renderToStaticMarkup(
      <TransactionTable
        transactions={[
          transaction({ transactionType: "expense", isReversal: true, absAmount: 714, amount: 714 }),
        ]}
      />,
    );

    const badges = parse(html)
      .querySelectorAll("tbody span")
      .filter((span) => span.text === "返金・取消");
    expect(badges).toHaveLength(2);
    for (const badge of badges) {
      expect(badge.parentNode?.text).toBe("事務所の家賃返金・取消");
      expect(badge.parentNode?.getAttribute("class")).toContain("flex");
      expect(badge.parentNode?.getAttribute("class")).toContain("items-center");
      expect(badge.getAttribute("class")).toContain("rounded-[4px]");
      expect(badge.getAttribute("class")).toContain("bg-[#F4F8F6]");
      expect(badge.getAttribute("class")).toContain("text-[#5B6470]");
    }
  });

  it("通常の収入・支出の行には「返金・取消」と表示しない", () => {
    const html = renderToStaticMarkup(<TransactionTable transactions={[transaction({})]} />);

    expect(html).not.toContain("返金・取消");
  });
});
