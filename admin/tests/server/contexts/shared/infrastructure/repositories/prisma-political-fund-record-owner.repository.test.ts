import type { PrismaClient } from "@prisma/client";
import { PrismaPoliticalFundRecordOwnerRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-political-fund-record-owner.repository";

const findMany = jest.fn();
const findSnapshot = jest.fn();
const findProfile = jest.fn();
const repository = new PrismaPoliticalFundRecordOwnerRepository({
  transaction: { findMany },
  balanceSnapshot: { findUnique: findSnapshot },
  organizationReportProfile: { findUnique: findProfile },
} as unknown as PrismaClient);

test("取引の持ち主の団体を重複なく返す", async () => {
  findMany.mockResolvedValue([
    { politicalOrganizationId: BigInt(1) },
    { politicalOrganizationId: BigInt(2) },
  ]);

  await expect(
    repository.findOrganizationIdsByTransactionIds([BigInt(10), BigInt(11)]),
  ).resolves.toEqual(["1", "2"]);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: { in: [BigInt(10), BigInt(11)] } },
      distinct: ["politicalOrganizationId"],
    }),
  );
});

test("残高・報告書プロフィールの持ち主の団体を返し、無ければ null を返す", async () => {
  findSnapshot.mockResolvedValueOnce({ politicalOrganizationId: BigInt(1) }).mockResolvedValue(null);
  findProfile.mockResolvedValueOnce({ politicalOrganizationId: BigInt(2) }).mockResolvedValue(null);

  await expect(repository.findOrganizationIdByBalanceSnapshotId(BigInt(5))).resolves.toBe("1");
  await expect(repository.findOrganizationIdByBalanceSnapshotId(BigInt(6))).resolves.toBeNull();
  await expect(repository.findOrganizationIdByReportProfileId(BigInt(7))).resolves.toBe("2");
  await expect(repository.findOrganizationIdByReportProfileId(BigInt(8))).resolves.toBeNull();
});
