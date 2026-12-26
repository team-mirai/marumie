import { revalidatePath } from "next/cache";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { ImportResearchFundSyncUsecase } from "@/server/contexts/research-fund/application/usecases/import-research-fund-sync-usecase";
import { runResearchFundSyncImport } from "@/server/contexts/research-fund/presentation/actions/run-research-fund-sync-import";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-role", () => ({ requireRole: jest.fn() }));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));
jest.mock("@/server/contexts/shared/infrastructure/storage/build-sync-import-file-storage", () => ({
  buildSyncImportFileStorage: jest.fn(),
}));

const INPUT = { storageKey: "file.json", confirmation: "taro" };
const RESULT = { politicians: [], cacheInvalidationError: null };

beforeEach(() => jest.resetAllMocks());
afterEach(() => jest.restoreAllMocks());

describe("runResearchFundSyncImport", () => {
  it("取り込みに成功したら結果を返し、admin の画面を再検証する", async () => {
    jest.spyOn(ImportResearchFundSyncUsecase.prototype, "execute").mockResolvedValue(RESULT);

    await expect(runResearchFundSyncImport(INPUT)).resolves.toEqual({ ok: true, result: RESULT });
    expect(requireRole).toHaveBeenCalledWith("admin");
    expect(revalidatePath).toHaveBeenCalledWith("/(auth)", "layout");
  });

  it("置き換えが確定した後の再検証に失敗しても、取り込みは成功として返す（置き換えをやり直させない）", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(ImportResearchFundSyncUsecase.prototype, "execute").mockResolvedValue(RESULT);
    jest.mocked(revalidatePath).mockImplementation(() => {
      throw new Error("revalidation failed");
    });

    await expect(runResearchFundSyncImport(INPUT)).resolves.toEqual({ ok: true, result: RESULT });
  });

  it("admin 以外は取り込めない", async () => {
    jest
      .mocked(requireRole)
      .mockRejectedValue(new AuthError("INSUFFICIENT_PERMISSION", "この機能を使う権限がありません"));
    const execute = jest.spyOn(ImportResearchFundSyncUsecase.prototype, "execute");

    await expect(runResearchFundSyncImport(INPUT)).rejects.toThrow("この機能を使う権限がありません");
    expect(execute).not.toHaveBeenCalled();
  });
});
