import { requirePoliticalFundWriterOfTransactions } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { BulkAssignCounterpartUsecase } from "@/server/contexts/report/application/usecases/bulk-assign-counterpart-usecase";
import { bulkAssignCounterpartAction } from "@/server/contexts/report/presentation/actions/bulk-assign-counterpart";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-political-fund-writer", () => ({
  requirePoliticalFundWriterOfTransactions: jest.fn(),
}));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));

test("担当外の取引は書き込まず、拒否の理由を結果で返す", async () => {
  const execute = jest.spyOn(BulkAssignCounterpartUsecase.prototype, "execute");
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(requirePoliticalFundWriterOfTransactions).mockRejectedValueOnce(new Error("担当外"));

  await expect(bulkAssignCounterpartAction(["1"], "2")).resolves.toMatchObject({ success: false, errors: ["担当外"] });
  expect(requirePoliticalFundWriterOfTransactions).toHaveBeenCalledWith(["1"]);
  expect(execute).not.toHaveBeenCalled();
});
