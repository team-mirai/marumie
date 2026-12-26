import { requirePoliticalFundWriter } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { DeletePoliticalOrganizationPhotoUsecase } from "@/server/contexts/shared/application/usecases/delete-political-organization-photo-usecase";
import { UploadPoliticalOrganizationPhotoUsecase } from "@/server/contexts/shared/application/usecases/upload-political-organization-photo-usecase";
import {
  deletePoliticalOrganizationPhoto,
  uploadPoliticalOrganizationPhoto,
} from "@/server/contexts/shared/presentation/actions/manage-political-organization-photo";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-political-fund-writer", () => ({
  requirePoliticalFundWriter: jest.fn(),
}));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));
jest.mock(
  "@/server/contexts/shared/infrastructure/storage/supabase-politician-photo-storage",
  () => ({ SupabasePoliticianPhotoStorage: { fromEnv: jest.fn() } }),
);

beforeEach(() => jest.clearAllMocks());

test.each([
  ["登録", UploadPoliticalOrganizationPhotoUsecase, () => uploadPoliticalOrganizationPhoto("2", new FormData())],
  ["削除", DeletePoliticalOrganizationPhotoUsecase, () => deletePoliticalOrganizationPhoto("2")],
])("担当外の政治団体の写真の%sは行わず、拒否の理由を結果で返す", async (_name, usecase, act) => {
  const execute = jest.spyOn(usecase.prototype, "execute");
  jest.mocked(requirePoliticalFundWriter).mockRejectedValueOnce(new Error("担当外"));

  await expect(act()).resolves.toEqual({ success: false, error: "担当外" });
  expect(requirePoliticalFundWriter).toHaveBeenCalledWith("2");
  expect(execute).not.toHaveBeenCalled();
});
