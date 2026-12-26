import { requirePoliticalFundWriterOfTransactions } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { UpdateGrantExpenditureFlagUsecase } from "@/server/contexts/report/application/usecases/update-grant-expenditure-flag-usecase";
import { updateGrantExpenditureFlagAction } from "@/server/contexts/report/presentation/actions/update-grant-expenditure-flag";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-political-fund-writer", () => ({
  requirePoliticalFundWriterOfTransactions: jest.fn(),
}));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));

test("担当外の取引は書き込まず、拒否の理由を結果で返す", async () => {
  const execute = jest.spyOn(UpdateGrantExpenditureFlagUsecase.prototype, "execute");
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(requirePoliticalFundWriterOfTransactions).mockRejectedValueOnce(new Error("担当外"));

  await expect(updateGrantExpenditureFlagAction("1", true)).resolves.toMatchObject({ success: false, errors: ["担当外"] });
  expect(requirePoliticalFundWriterOfTransactions).toHaveBeenCalledWith(["1"]);
  expect(execute).not.toHaveBeenCalled();
});
