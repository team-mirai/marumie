jest.mock("next/navigation", () => ({
  notFound: jest.fn(),
  redirect: jest.fn(),
}));
jest.mock("@/server/contexts/public-finance/presentation/loaders/load-organizations", () => ({
  loadOrganizations: jest.fn(),
}));
jest.mock(
  "@/server/contexts/public-finance/presentation/loaders/load-transactions-page-data",
  () => ({
    loadTransactionsPageData: jest.fn(),
  }),
);
jest.mock("@/client/components/common/SiteBottomBlock", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/client/components/layout/Breadcrumbs", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/client/components/layout/MainColumn", () => ({ __esModule: true, default: () => null }));
jest.mock("@/client/components/layout/SectionCard", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  "@/client/components/top-page/features/transactions-table/InteractiveTransactionTable",
  () => ({
    __esModule: true,
    default: () => null,
  }),
);

import TransactionsPage, {
  generateMetadata,
} from "@/app/o/[slug]/[year]/transactions/page";
import { notFound } from "next/navigation";
import { loadOrganizations } from "@/server/contexts/public-finance/presentation/loaders/load-organizations";
import { loadTransactionsPageData } from "@/server/contexts/public-finance/presentation/loaders/load-transactions-page-data";

const notFoundMock = jest.mocked(notFound);
const loadOrganizationsMock = loadOrganizations as jest.Mock;
const loadTransactionsPageDataMock = loadTransactionsPageData as jest.Mock;

describe("TransactionsPage (/o/[slug]/[year]/transactions)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    loadOrganizationsMock.mockResolvedValue({
      default: "team-mirai",
      organizations: [{ slug: "team-mirai", displayName: "チームみらい" }],
    });
    loadTransactionsPageDataMock.mockResolvedValue({
      transactions: [],
      total: 0,
      page: 1,
      perPage: 50,
      totalPages: 1,
      politicalOrganizations: [{ slug: "team-mirai", displayName: "チームみらい" }],
      lastUpdatedAt: null,
    });
  });

  describe("generateMetadata", () => {
    it("存在する slug では団体名入りのタイトルにする", async () => {
      const metadata = await generateMetadata({
        params: Promise.resolve({ slug: "team-mirai", year: "2026" }),
      });
      expect(metadata.title).toBe("チームみらいのすべての出入金");
    });

    it("存在しない slug では団体名なしのタイトルにする", async () => {
      const metadata = await generateMetadata({
        params: Promise.resolve({ slug: "unknown-slug", year: "2026" }),
      });
      expect(metadata.title).toBe("すべての出入金");
    });
  });

  it("年度が数字でない場合は notFound() を呼び出す", async () => {
    await TransactionsPage({
      params: Promise.resolve({ slug: "team-mirai", year: "invalid-year" }),
      searchParams: Promise.resolve({}),
    });

    expect(notFoundMock).toHaveBeenCalled();
  });

  it("年度が4桁でない場合（前置ゼロ付き等）は notFound() を呼び出す", async () => {
    await TransactionsPage({
      params: Promise.resolve({ slug: "team-mirai", year: "02026" }),
      searchParams: Promise.resolve({}),
    });

    expect(notFoundMock).toHaveBeenCalled();
  });

  it("公開していない年度の場合は notFound() を呼び出す", async () => {
    await TransactionsPage({
      params: Promise.resolve({ slug: "team-mirai", year: "2020" }),
      searchParams: Promise.resolve({}),
    });

    expect(notFoundMock).toHaveBeenCalled();
  });

  it("存在しない slug の場合は notFound() を呼び出す", async () => {
    await TransactionsPage({
      params: Promise.resolve({ slug: "unknown-slug", year: "2026" }),
      searchParams: Promise.resolve({}),
    });

    expect(notFoundMock).toHaveBeenCalled();
  });
});
