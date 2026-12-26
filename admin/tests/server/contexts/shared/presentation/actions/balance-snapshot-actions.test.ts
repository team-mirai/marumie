import { revalidatePath } from "next/cache";
import {
  requirePoliticalFundWriter,
  requirePoliticalFundWriterOfBalanceSnapshot,
} from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { PrismaBalanceSnapshotRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-balance-snapshot.repository";
import { createBalanceSnapshot } from "@/server/contexts/shared/presentation/actions/create-balance-snapshot";
import { deleteBalanceSnapshot } from "@/server/contexts/shared/presentation/actions/delete-balance-snapshot";

jest.mock("@/server/contexts/auth/presentation/loaders/require-political-fund-writer", () => ({
  requirePoliticalFundWriter: jest.fn(),
  requirePoliticalFundWriterOfBalanceSnapshot: jest.fn(),
}));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

const input = { politicalOrganizationId: "10", snapshotDate: "2025-03-31", balance: 1000 };

let create: jest.SpyInstance;
let remove: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  create = jest.spyOn(PrismaBalanceSnapshotRepository.prototype, "create").mockResolvedValue({
    id: "1",
    political_organization_id: "10",
    snapshot_date: new Date("2025-03-31"),
    balance: 1000,
    created_at: new Date("2025-04-01"),
    updated_at: new Date("2025-04-01"),
  });
  remove = jest.spyOn(PrismaBalanceSnapshotRepository.prototype, "delete").mockResolvedValue();
});
afterEach(() => jest.restoreAllMocks());

describe("createBalanceSnapshot", () => {
  it("登録できたら成功を返す", async () => {
    await expect(createBalanceSnapshot(input)).resolves.toEqual({ success: true });
    expect(revalidatePath).toHaveBeenCalledWith("/balance-snapshots");
  });

  it("未来の日付は、ドメインの却下理由をそのまま返す", async () => {
    await expect(
      createBalanceSnapshot({ ...input, snapshotDate: "2999-01-01" }),
    ).resolves.toEqual({ success: false, error: "未来の日付は登録できません" });
    expect(create).not.toHaveBeenCalled();
  });

  it("想定外の例外は、内部の文言を出さずに失敗を返す", async () => {
    create.mockRejectedValue(new Error("Database error"));

    await expect(createBalanceSnapshot(input)).resolves.toEqual({
      success: false,
      error: "残高スナップショットの登録に失敗しました",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("権限が無ければ登録しない", async () => {
    (requirePoliticalFundWriter as jest.Mock).mockRejectedValueOnce(
      new Error("この機能を使う権限がありません"),
    );

    await expect(createBalanceSnapshot(input)).rejects.toThrow("この機能を使う権限がありません");
    expect(create).not.toHaveBeenCalled();
  });
});

describe("deleteBalanceSnapshot", () => {
  it("削除できたら成功を返す", async () => {
    await expect(deleteBalanceSnapshot("1")).resolves.toEqual({ success: true });
    expect(remove).toHaveBeenCalledWith("1");
    expect(revalidatePath).toHaveBeenCalledWith("/balance-snapshots");
  });

  it("想定外の例外は、内部の文言を出さずに失敗を返す", async () => {
    remove.mockRejectedValue(new Error("Database error"));

    await expect(deleteBalanceSnapshot("1")).resolves.toEqual({
      success: false,
      error: "残高スナップショットの削除に失敗しました",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("権限が無ければ削除しない", async () => {
    (requirePoliticalFundWriterOfBalanceSnapshot as jest.Mock).mockRejectedValueOnce(
      new Error("担当外の政治団体のため閲覧のみです"),
    );

    await expect(deleteBalanceSnapshot("1")).rejects.toThrow("担当外の政治団体のため閲覧のみです");
    expect(remove).not.toHaveBeenCalled();
  });
});
