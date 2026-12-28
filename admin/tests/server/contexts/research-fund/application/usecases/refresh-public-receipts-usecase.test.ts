import { RefreshPublicReceiptsUsecase } from "@/server/contexts/research-fund/application/usecases/refresh-public-receipts-usecase";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

const repository = { hasPublishedEntry: jest.fn() } as unknown as jest.Mocked<DocumentMaskingRepository>;
const cacheInvalidator = { invalidateWebappCache: jest.fn() };
const usecase = new RefreshPublicReceiptsUsecase(repository, cacheInvalidator);

beforeEach(() => {
  jest.resetAllMocks();
  cacheInvalidator.invalidateWebappCache.mockResolvedValue(undefined);
});

describe("RefreshPublicReceiptsUsecase（#2320）", () => {
  it("公開中の仕訳に使われている書類の確認・作り直しは、古い領収書が見え続けないようまる見えのキャッシュを捨てる", async () => {
    repository.hasPublishedEntry.mockResolvedValue(true);

    await expect(usecase.execute({ bookId: "12", documentId: "42" })).resolves.toBeNull();
    expect(repository.hasPublishedEntry).toHaveBeenCalledWith("12", "42");
    expect(cacheInvalidator.invalidateWebappCache).toHaveBeenCalledTimes(1);
  });

  it("公開中の仕訳に使われていない書類では、まる見えのキャッシュを捨てない", async () => {
    repository.hasPublishedEntry.mockResolvedValue(false);

    await expect(usecase.execute({ bookId: "12", documentId: "42" })).resolves.toBeNull();
    expect(cacheInvalidator.invalidateWebappCache).not.toHaveBeenCalled();
  });

  it("キャッシュを捨てられなかったら、記録は済んだものとして警告を返す", async () => {
    repository.hasPublishedEntry.mockResolvedValue(true);
    cacheInvalidator.invalidateWebappCache.mockRejectedValue(new Error("timeout"));

    await expect(usecase.execute({ bookId: "12", documentId: "42" })).resolves.toBe("timeout");
  });

  it("公開中かを判定できなかったら、警告を返す", async () => {
    repository.hasPublishedEntry.mockRejectedValue(new Error("db"));

    await expect(usecase.execute({ bookId: "12", documentId: "42" })).resolves.toContain("判定できませんでした");
    expect(cacheInvalidator.invalidateWebappCache).not.toHaveBeenCalled();
  });

  it("一括の作り直しで書類を 1 件以上戻したときだけ、キャッシュを捨てる", async () => {
    await expect(usecase.execute({ regeneratedCount: 0 })).resolves.toBeNull();
    expect(cacheInvalidator.invalidateWebappCache).not.toHaveBeenCalled();

    await expect(usecase.execute({ regeneratedCount: 3 })).resolves.toBeNull();
    expect(cacheInvalidator.invalidateWebappCache).toHaveBeenCalledTimes(1);
  });
});
