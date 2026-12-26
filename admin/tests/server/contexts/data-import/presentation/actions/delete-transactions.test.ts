import { deleteAllTransactionsAction } from "@/server/contexts/data-import/presentation/actions/delete-all-transactions";
import { bulkDeleteTransactionsAction } from "@/server/contexts/data-import/presentation/actions/bulk-delete-transactions";
import {
  requirePoliticalFundWriter,
  requirePoliticalFundWriterOfTransactions,
} from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";

jest.mock("next/cache", () => ({ updateTag: jest.fn() }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-political-fund-writer", () => ({
  requirePoliticalFundWriter: jest.fn(),
  requirePoliticalFundWriterOfTransactions: jest.fn(),
}));
jest.mock("@/server/contexts/auth/presentation/loaders/require-role", () => ({
  requireRole: jest.fn(),
}));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({
  prisma: { transaction: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) } },
}));
jest.mock(
  "@/server/contexts/shared/infrastructure/services/webapp-cache-invalidator",
  () => ({ WebappCacheInvalidator: jest.fn(() => ({ invalidateWebappCache: jest.fn() })) }),
);

const denied = new Error("denied");
beforeEach(() => jest.clearAllMocks());

test("担当外の取引を含む一括削除は、1 件も消さずに拒否する", async () => {
  jest.mocked(requirePoliticalFundWriterOfTransactions).mockRejectedValueOnce(denied);

  await expect(bulkDeleteTransactionsAction(["1", "2"])).rejects.toBe(denied);
  expect(requirePoliticalFundWriterOfTransactions).toHaveBeenCalledWith(["1", "2"]);
  expect(prisma.transaction.deleteMany).not.toHaveBeenCalled();
});

test("団体を指定した全件削除は、その団体の担当であることを確かめる", async () => {
  jest.mocked(requirePoliticalFundWriter).mockRejectedValueOnce(denied);

  await expect(deleteAllTransactionsAction("2")).rejects.toBe(denied);
  expect(requirePoliticalFundWriter).toHaveBeenCalledWith("2");
  expect(prisma.transaction.deleteMany).not.toHaveBeenCalled();
});

test.each([undefined, ""])("団体を指定しない全件削除（%p）は admin だけができる", async (id) => {
  jest.mocked(requireRole).mockRejectedValueOnce(denied);

  await expect(deleteAllTransactionsAction(id)).rejects.toBe(denied);
  expect(requireRole).toHaveBeenCalledWith("admin");
  expect(prisma.transaction.deleteMany).not.toHaveBeenCalled();
});
