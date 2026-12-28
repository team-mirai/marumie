import { revalidatePath } from "next/cache";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { RefreshPublicReceiptsUsecase } from "@/server/contexts/research-fund/application/usecases/refresh-public-receipts-usecase";
import { RequestAllDocumentMaskingsUsecase } from "@/server/contexts/research-fund/application/usecases/request-all-document-maskings-usecase";
import { regenerateAllDocumentMaskings } from "@/server/contexts/research-fund/presentation/actions/regenerate-all-document-maskings";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-role", () => ({ requireRole: jest.fn() }));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));
jest.mock("@/server/contexts/research-fund/infrastructure/queue/vercel-document-masking-queue", () => ({
  buildDocumentMaskingQueue: () => ({ enabled: false, notify: jest.fn() }),
}));

beforeEach(() => jest.resetAllMocks());
afterEach(() => jest.restoreAllMocks());

describe("regenerateAllDocumentMaskings", () => {
  it("admin だけに許し、作り直しの対象に戻した件数を返して、まる見えのキャッシュを捨てて再検証する", async () => {
    const execute = jest
      .spyOn(RequestAllDocumentMaskingsUsecase.prototype, "execute")
      .mockResolvedValue({ requested: 12, notified: 3 });
    const refresh = jest
      .spyOn(RefreshPublicReceiptsUsecase.prototype, "execute")
      .mockResolvedValue(null);

    await expect(regenerateAllDocumentMaskings()).resolves.toEqual({
      success: true,
      requested: 12,
      cacheWarning: null,
    });
    expect(requireRole).toHaveBeenCalledWith("admin");
    expect(execute).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith({ regeneratedCount: 12 });
    expect(revalidatePath).toHaveBeenCalledWith("/(auth)", "layout");
  });

  it("admin 以外は拒否され、書類を作り直しの対象に戻さない", async () => {
    jest
      .mocked(requireRole)
      .mockRejectedValue(new AuthError("INSUFFICIENT_PERMISSION", "この機能を使う権限がありません"));
    const execute = jest.spyOn(RequestAllDocumentMaskingsUsecase.prototype, "execute");

    await expect(regenerateAllDocumentMaskings()).rejects.toThrow("この機能を使う権限がありません");
    expect(execute).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("想定外の例外の詳細は返さず再検証しない", async () => {
    jest
      .spyOn(RequestAllDocumentMaskingsUsecase.prototype, "execute")
      .mockRejectedValue(new Error("database password=secret"));

    await expect(regenerateAllDocumentMaskings()).resolves.toEqual({
      success: false,
      error: "公開領収書の一括の作り直しを受け付けられませんでした。時間をおいて再度お試しください",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
