import { Prisma, type PrismaClient } from "@prisma/client";
import { PrismaDocumentMaskingRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-document-masking.repository";

describe("PrismaDocumentMaskingRepository", () => {
  const delegate = {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    groupBy: jest.fn(),
    updateMany: jest.fn(),
  };
  type Run = (tx: unknown) => unknown;
  const prisma: { researchFundDocument: typeof delegate; $transaction: jest.Mock } = {
    researchFundDocument: delegate,
    $transaction: jest.fn(),
  };
  const repository = new PrismaDocumentMaskingRepository(prisma as unknown as PrismaClient);
  const startedAt = new Date("2026-10-18T00:00:00.123Z");
  const claimed = {
    documentId: "42",
    storageKey: "key",
    mime: "application/pdf",
    instruction: null,
    startedAt,
  };
  const stillClaimed = { id: BigInt(42), maskingStatus: "running", maskingStartedAt: startedAt };

  const regions = [
    { page: 1, x: 0.1, y: 0.2, width: 0.3, height: 0.05, label: "住所" as const },
    { page: 2, x: 0, y: 0.5, width: 1, height: 0.1, label: "電話番号" as const },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (run: Run) => run(prisma));
  });

  it("帳簿の書類の状態を返す（版のファイルの有無は masked_key で判断する）", async () => {
    delegate.findMany.mockResolvedValue([
      { id: BigInt(1), maskingStatus: "succeeded", maskingError: null, maskedRegionCount: 2, maskingRegions: regions, maskedKey: "m", maskingInstruction: "氏名も塗る" },
      { id: BigInt(2), maskingStatus: "failed", maskingError: "理由", maskedRegionCount: null, maskingRegions: null, maskedKey: null, maskingInstruction: null },
      { id: BigInt(3), maskingStatus: "pending", maskingError: "作り直しの印", maskedRegionCount: null, maskingRegions: null, maskedKey: null, maskingInstruction: null },
    ]);

    expect(await repository.listByBook("12")).toEqual([
      { documentId: "1", status: "succeeded", error: null, regionCount: 2, regions, hasMaskedVersion: true, instruction: "氏名も塗る" },
      { documentId: "2", status: "failed", error: "理由", regionCount: null, regions: null, hasMaskedVersion: false, instruction: null },
      { documentId: "3", status: "pending", error: null, regionCount: null, regions: null, hasMaskedVersion: false, instruction: null },
    ]);
    expect(delegate.findMany.mock.calls[0][0].where).toEqual({ bookId: BigInt(12) });
  });

  it.each([
    ["位置が保存されていない書類は null", null, null],
    ["1 か所もマスクしていない書類は空の配列", [], []],
    ["読めない形の値は null", [{ page: 1, label: "住所" }], null],
  ])("%s を返す", async (_, stored, expected) => {
    delegate.findMany.mockResolvedValue([
      { id: BigInt(1), maskingStatus: "succeeded", maskingError: null, maskedRegionCount: 0, maskingRegions: stored, maskedKey: "m", maskingInstruction: null },
    ]);

    expect((await repository.listByBook("12"))[0].regions).toEqual(expected);
  });

  it("1 か所もマスクしなかった書類は、位置を空の配列で保存する", async () => {
    delegate.findFirst.mockResolvedValue({ maskedKey: null });
    delegate.updateMany.mockResolvedValue({ count: 1 });

    await repository.complete({ claimed, maskedKey: "new", regions: [] });

    expect(delegate.updateMany.mock.calls[0][0].data).toMatchObject({ maskedRegionCount: 0, maskingRegions: [] });
  });

  it("位置と種類のほかの値（隠した文字列など）が渡されても保存しない", async () => {
    delegate.findFirst.mockResolvedValue({ maskedKey: null });
    delegate.updateMany.mockResolvedValue({ count: 1 });
    const withText = regions.map((region) => ({ ...region, text: "090-1234-5678" }));

    await repository.complete({ claimed, maskedKey: "new", regions: withText });

    expect(delegate.updateMany.mock.calls[0][0].data.maskingRegions).toEqual(regions);
  });

  it("すべての帳簿の未作成・作成中の件数を数える", async () => {
    delegate.groupBy.mockResolvedValue([{ maskingStatus: "pending", _count: { _all: 3 } }]);

    expect(await repository.countUnfinished()).toEqual({ pending: 3, running: 0 });
    expect(delegate.groupBy.mock.calls[0][0].where).toEqual({
      maskingStatus: { in: ["pending", "running"] },
    });
  });

  it("失効した作成中の書類（着手の時刻が無いものを含む）を、すべての帳簿から探す", async () => {
    const staleBefore = new Date();
    delegate.findMany.mockResolvedValue([
      { id: BigInt(1), maskingStartedAt: null, maskingError: null },
      { id: BigInt(2), maskingStartedAt: startedAt, maskingError: "印" },
    ]);

    expect(await repository.findStalled(staleBefore)).toEqual([
      { documentId: "1", startedAt: null, error: null },
      { documentId: "2", startedAt, error: "印" },
    ]);
    expect(delegate.findMany.mock.calls[0][0].where).toEqual({
      maskingStatus: "running",
      OR: [{ maskingStartedAt: null }, { maskingStartedAt: { lt: staleBefore } }],
    });
  });

  it.each([
    [{ status: "pending" as const, error: "印" }],
    [{ status: "failed" as const, error: "止まりました" }],
  ])("失効した書類を、見つけたときのまま作成中なら行き先の状態にする: %p", async (destination) => {
    delegate.updateMany.mockResolvedValue({ count: 1 });

    expect(await repository.release({ documentId: "42", startedAt, error: null }, destination)).toBe(true);
    expect(delegate.updateMany).toHaveBeenCalledWith({
      where: stillClaimed,
      data: {
        maskingStatus: destination.status,
        maskingStartedAt: null,
        maskingError: destination.error,
        maskedRegionCount: null,
        maskingRegions: Prisma.DbNull,
      },
    });
  });

  it("見つけた後に作成が終わっていた書類は記録しない", async () => {
    delegate.updateMany.mockResolvedValue({ count: 0 });

    expect(
      await repository.release({ documentId: "42", startedAt, error: null }, { status: "pending", error: "印" }),
    ).toBe(false);
  });

  it("最も古い未作成の書類を作成中にして返し、別の実行が先に着手した書類は飛ばす", async () => {
    delegate.findMany.mockResolvedValue([
      { id: BigInt(1), storageKey: "k1", mime: "image/png", maskingInstruction: null },
      { id: BigInt(2), storageKey: "k2", mime: "application/pdf", maskingInstruction: "氏名も塗る" },
    ]);
    delegate.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });

    const result = await repository.claimNext();

    expect(result).toEqual({
      documentId: "2",
      storageKey: "k2",
      mime: "application/pdf",
      instruction: "氏名も塗る",
      startedAt: expect.any(Date),
    });
    expect(delegate.findMany.mock.calls[0][0]).toMatchObject({
      where: { maskingStatus: "pending" },
      orderBy: { id: "asc" },
    });
    expect(delegate.updateMany).toHaveBeenLastCalledWith({
      where: { id: BigInt(2), storageKey: "k2", maskingStatus: "pending" },
      data: { maskingStatus: "running", maskingStartedAt: result?.startedAt },
    });
  });

  it("すべての候補を別の実行が先に着手していたら null を返す", async () => {
    delegate.findMany.mockResolvedValue([
      { id: BigInt(1), storageKey: "k1", mime: "image/png", maskingInstruction: null },
    ]);
    delegate.updateMany.mockResolvedValue({ count: 0 });

    expect(await repository.claimNext()).toBeNull();
  });

  it("着手したときのまま作成中なら、作った版を記録して前の版のキーを返す", async () => {
    delegate.findFirst.mockResolvedValue({ maskedKey: "old" });
    delegate.updateMany.mockResolvedValue({ count: 1 });

    expect(await repository.complete({ claimed, maskedKey: "new", regions })).toEqual({
      recorded: true,
      replacedKey: "old",
    });
    expect(delegate.updateMany).toHaveBeenCalledWith({
      where: stillClaimed,
      data: {
        maskingStatus: "succeeded",
        maskedKey: "new",
        maskedRegionCount: 2,
        maskingRegions: regions,
        maskingError: null,
      },
    });
  });

  it("失効して別の実行が着手し直していたら記録しない", async () => {
    delegate.findFirst.mockResolvedValue(null);

    expect(await repository.complete({ claimed, maskedKey: "new", regions })).toEqual({
      recorded: false,
    });
    expect(delegate.updateMany).not.toHaveBeenCalled();
  });

  it("失敗は着手したときのまま作成中の書類にだけ記録し、マスク箇所の数と位置を消す", async () => {
    await repository.fail(claimed, "理由");

    expect(delegate.updateMany).toHaveBeenCalledWith({
      where: stillClaimed,
      data: { maskingStatus: "failed", maskingError: "理由", maskedRegionCount: null, maskingRegions: Prisma.DbNull },
    });
  });

  it.each([["氏名も塗る"], [null]])(
    "作成中でない書類を作り直しの対象に戻し、追加の指示を保存する（前の版のキーは残す）: %p",
    async (instruction) => {
      delegate.updateMany.mockResolvedValue({ count: 1 });

      expect(await repository.request("12", "42", instruction, ["pending", "failed"])).toEqual({ requested: true });
      expect(delegate.updateMany).toHaveBeenCalledWith({
        where: { id: BigInt(42), bookId: BigInt(12), maskingStatus: { in: ["pending", "failed"] } },
        data: {
          maskingStatus: "pending",
          maskingStartedAt: null,
          maskingError: null,
          maskedRegionCount: null,
          maskingRegions: Prisma.DbNull,
          maskingInstruction: instruction,
        },
      });
    },
  );

  it.each([
    [{ maskingStatus: "running" }, { requested: false, status: "running" }],
    [null, null],
  ])("作り直しの対象に戻せなかったときはその時点の状態を返す: %p", async (row, expected) => {
    delegate.updateMany.mockResolvedValue({ count: 0 });
    delegate.findFirst.mockResolvedValue(row);

    expect(await repository.request("12", "42", null, ["pending"])).toEqual(expected);
  });

  it("公開領収書のキーを帳簿の範囲で引く", async () => {
    delegate.findFirst.mockResolvedValueOnce({ maskedKey: "m" }).mockResolvedValueOnce({ maskedKey: null }).mockResolvedValueOnce(null);

    expect(await repository.findMaskedKey("12", "42")).toBe("m");
    expect(await repository.findMaskedKey("12", "42")).toBeNull();
    expect(await repository.findMaskedKey("12", "42")).toBeUndefined();
    expect(delegate.findFirst.mock.calls[0][0].where).toEqual({ id: BigInt(42), bookId: BigInt(12) });
  });

  it("すべての帳簿の書類を状態ごとに数え、書類の無い状態は 0 にする", async () => {
    delegate.groupBy.mockResolvedValue([
      { maskingStatus: "succeeded", _count: { _all: 5 } },
      { maskingStatus: "failed", _count: { _all: 2 } },
    ]);

    expect(await repository.countByStatus()).toEqual({ pending: 0, running: 0, succeeded: 5, failed: 2 });
    expect(delegate.groupBy.mock.calls[0][0].where).toBeUndefined();
  });

  it("指定した状態の書類だけを、すべての帳簿から作り直しの対象に戻し、追加の指示は消さない", async () => {
    delegate.updateMany.mockResolvedValue({ count: 12 });

    expect(await repository.requestAll(["succeeded", "failed"])).toBe(12);
    const args = delegate.updateMany.mock.calls[0][0];
    expect(args.where).toEqual({ maskingStatus: { in: ["succeeded", "failed"] } });
    expect(args.data).toEqual({
      maskingStatus: "pending",
      maskingStartedAt: null,
      maskingError: null,
      maskedRegionCount: null,
      maskingRegions: Prisma.DbNull,
    });
    expect(args.data).not.toHaveProperty("maskingInstruction");
  });
});
