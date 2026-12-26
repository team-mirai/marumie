import {
  requirePoliticalFundWriter,
  requirePoliticalFundWriterOfReportProfile,
} from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { SaveOrganizationProfileUsecase } from "@/server/contexts/report/application/usecases/save-organization-profile-usecase";
import { saveOrganizationProfile } from "@/server/contexts/report/presentation/actions/save-organization-profile";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-political-fund-writer", () => ({
  requirePoliticalFundWriter: jest.fn(),
  requirePoliticalFundWriterOfReportProfile: jest.fn(),
}));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));

test("担当の団体を名乗っても、更新するプロフィールの持ち主が担当外なら保存しない", async () => {
  const denied = new Error("denied");
  jest.mocked(requirePoliticalFundWriterOfReportProfile).mockRejectedValueOnce(denied);
  const execute = jest.spyOn(SaveOrganizationProfileUsecase.prototype, "execute");

  await expect(
    saveOrganizationProfile({ id: "9", politicalOrganizationId: "1", financialYear: 2026 }),
  ).rejects.toBe(denied);
  expect(requirePoliticalFundWriter).toHaveBeenCalledWith("1");
  expect(requirePoliticalFundWriterOfReportProfile).toHaveBeenCalledWith("9");
  expect(execute).not.toHaveBeenCalled();
});
