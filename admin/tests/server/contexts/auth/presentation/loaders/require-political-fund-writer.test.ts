import type { AuthUser } from "@/server/contexts/auth/domain/models/auth-user";
import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";
import { AuthError } from "@/server/contexts/auth/domain/errors/auth-error";
import { getCurrentUser } from "@/server/contexts/auth/presentation/loaders/load-current-user";
import {
  loadPoliticalFundWritePermission,
  requirePoliticalFundWriter,
  requirePoliticalFundWriterOfBalanceSnapshot,
  requirePoliticalFundWriterOfReportProfile,
  requirePoliticalFundWriterOfTransactions,
} from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { PrismaPoliticalFundRecordOwnerRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-political-fund-record-owner.repository";
import { PrismaUserRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-user.repository";

jest.mock("react", () => ({ ...jest.requireActual("react"), cache: (fn: unknown) => fn }));
jest.mock("@/server/contexts/auth/presentation/loaders/load-current-user", () => ({
  getCurrentUser: jest.fn(),
}));
jest.mock("@/server/contexts/auth/presentation/loaders/require-role", () => ({
  requireRole: jest.fn(),
}));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));

const userWith = (roles: UserRole[]): AuthUser => ({
  id: "user-1",
  authId: "auth-1",
  email: "user@example.com",
  roles,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
});
const owners = PrismaPoliticalFundRecordOwnerRepository.prototype;
const denied = { name: "AuthError", code: "INSUFFICIENT_PERMISSION" };

let findAssigned: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  findAssigned = jest
    .spyOn(PrismaUserRepository.prototype, "findAssignedPoliticalOrganizationIds")
    .mockResolvedValue(["1", "3"]);
  jest.mocked(requireRole).mockResolvedValue(userWith(["political_fund"]));
});
afterEach(() => jest.restoreAllMocks());

describe("requirePoliticalFundWriter", () => {
  it("担当の政治団体なら書き込める（political_fund ロールの確認も通す）", async () => {
    await expect(requirePoliticalFundWriter("1")).resolves.toMatchObject({ id: "user-1" });
    expect(requireRole).toHaveBeenCalledWith("political_fund");
    expect(findAssigned).toHaveBeenCalledWith("user-1");
  });

  it.each(["2", "", "01", "1abc"])("担当外の政治団体（%p）への書き込みは拒否する", async (id) => {
    await expect(requirePoliticalFundWriter(id)).rejects.toMatchObject(denied);
  });

  it("admin は担当が無くても書き込める", async () => {
    jest.mocked(requireRole).mockResolvedValue(userWith(["admin"]));

    await expect(requirePoliticalFundWriter("2")).resolves.toMatchObject({ roles: ["admin"] });
    expect(findAssigned).not.toHaveBeenCalled();
  });

  it("ロールの確認で落ちたら、担当を見ずにそのまま投げる", async () => {
    const error = new AuthError("INSUFFICIENT_PERMISSION", "この機能を使う権限がありません");
    jest.mocked(requireRole).mockRejectedValue(error);

    await expect(requirePoliticalFundWriter("1")).rejects.toBe(error);
    expect(findAssigned).not.toHaveBeenCalled();
  });
});

describe("requirePoliticalFundWriterOfTransactions", () => {
  it("すべての取引が担当の団体のものなら書き込める", async () => {
    const find = jest
      .spyOn(owners, "findOrganizationIdsByTransactionIds")
      .mockResolvedValue(["1", "3"]);

    await expect(requirePoliticalFundWriterOfTransactions(["10", "11"])).resolves.toBeDefined();
    expect(find).toHaveBeenCalledWith([BigInt(10), BigInt(11)]);
  });

  it("担当外の団体の取引が 1 件でも含まれていれば全体を拒否する", async () => {
    jest.spyOn(owners, "findOrganizationIdsByTransactionIds").mockResolvedValue(["1", "2"]);

    await expect(requirePoliticalFundWriterOfTransactions(["10", "20"])).rejects.toMatchObject(
      denied,
    );
  });

  it.each(["0x14", " 20 ", "abc", ""])(
    "持ち主を確かめられない形式の ID（%p）は拒否する",
    async (id) => {
      const find = jest.spyOn(owners, "findOrganizationIdsByTransactionIds");

      await expect(requirePoliticalFundWriterOfTransactions(["10", id])).rejects.toMatchObject(
        denied,
      );
      expect(find).not.toHaveBeenCalled();
    },
  );

  it("admin は持ち主を調べずに書き込める", async () => {
    jest.mocked(requireRole).mockResolvedValue(userWith(["admin"]));
    const find = jest.spyOn(owners, "findOrganizationIdsByTransactionIds");

    await expect(requirePoliticalFundWriterOfTransactions(["20"])).resolves.toBeDefined();
    expect(find).not.toHaveBeenCalled();
  });
});

describe.each([
  {
    name: "残高",
    method: "findOrganizationIdByBalanceSnapshotId",
    guard: requirePoliticalFundWriterOfBalanceSnapshot,
  },
  {
    name: "報告書プロフィール",
    method: "findOrganizationIdByReportProfileId",
    guard: requirePoliticalFundWriterOfReportProfile,
  },
] as const)("$name の ID だけを受け取るガード", ({ method, guard }) => {
  it("持ち主の団体が担当なら書き込め、担当外なら拒否する", async () => {
    const find = jest.spyOn(owners, method).mockResolvedValueOnce("3").mockResolvedValueOnce("2");

    await expect(guard("7")).resolves.toBeDefined();
    await expect(guard("8")).rejects.toMatchObject(denied);
    expect(find).toHaveBeenNthCalledWith(1, BigInt(7));
  });
});

describe("loadPoliticalFundWritePermission", () => {
  it.each([
    ["political_fund は担当の団体だけ", userWith(["political_fund"]), true, false],
    ["admin はすべての団体", userWith(["admin"]), true, true],
    ["未認証ならどの団体も不可", null, false, false],
  ])("%s", async (_, user, assigned, unassigned) => {
    jest.mocked(getCurrentUser).mockResolvedValue(user);

    const canWrite = await loadPoliticalFundWritePermission();
    expect(canWrite("1")).toBe(assigned);
    expect(canWrite("2")).toBe(unassigned);
  });
});
