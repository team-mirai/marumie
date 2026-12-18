import { parse } from "node-html-parser";
import { renderToStaticMarkup } from "react-dom/server";
import InteractiveTransactionTable from "@/client/components/top-page/features/transactions-table/InteractiveTransactionTable";

jest.mock("next/navigation", () => ({
  usePathname: () => "/o/sample-party/2026/transactions",
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock("@/server/contexts/public-finance/presentation/loaders/load-transactions-for-csv", () => ({
  downloadTransactionsCsv: jest.fn(),
}));

describe("InteractiveTransactionTable", () => {
  it("取引が0件の場合はPC・SPともに空の案内を表示し、ページ送りは表示しない", () => {
    const html = renderToStaticMarkup(
      <InteractiveTransactionTable
        slug="sample-party"
        year={2026}
        transactions={[]}
        total={0}
        page={1}
        perPage={25}
        totalPages={0}
        sort="new"
      />,
    );
    const rendered = parse(html);
    expect(html.match(/該当する取引はありません/g)).toHaveLength(2);
    expect(html).not.toContain("0件中 1-0件");
    expect(rendered.querySelectorAll('button[aria-label="前のページ"]')).toHaveLength(0);
    expect(rendered.querySelectorAll('button[aria-label="次のページ"]')).toHaveLength(0);
    expect(html.match(/出入金履歴をCSVでダウンロード/g)).toHaveLength(2);
  });
});
