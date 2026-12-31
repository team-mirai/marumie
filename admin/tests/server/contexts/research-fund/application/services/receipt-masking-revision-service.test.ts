import { ReceiptMaskingRevisionService } from "@/server/contexts/research-fund/application/services/receipt-masking-revision-service";
import type { DocumentMaskingRegion, RasterImage } from "@/server/contexts/research-fund/domain/models/masking-region";
import type { MaskingRequestPageStatus } from "@/server/contexts/research-fund/domain/models/masking-revision";
import type { PageText, TextChar } from "@/server/contexts/research-fund/domain/models/page-text";
import type { DocumentRasterCodec } from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import type {
  MaskingRevisionAdvisor,
  MaskingRevisionAnswer,
} from "@/server/contexts/research-fund/domain/repositories/masking-revision-advisor.interface";
import type { PageTextReader } from "@/server/contexts/research-fund/domain/repositories/page-text-reader.interface";

const WIDTH = 200;
const HEIGHT = 100;

function line(text: string, y: number): { chars: TextChar[] } {
  return {
    chars: Array.from(text, (char, index) => ({ text: char, box: { x: 10 + index * 8, y, width: 8, height: 10 } })),
  };
}

const TEXT: PageText = {
  lines: [line("宿泊者 東京都架空区1-2-3", 10), line("合計金額 12,345円", 40), line("担当 山田太郎", 70)],
};

const ADDRESS: DocumentMaskingRegion = { page: 1, x: 0.25, y: 0.125, width: 0.5, height: 0.125, label: "住所" };
const AMOUNT: DocumentMaskingRegion = { page: 1, x: 0.5, y: 0.375, width: 0.25, height: 0.125, label: "個人情報" };

function fakeCodec(pageCount = 1, text: PageText = TEXT) {
  const written: RasterImage[][] = [];
  const codec: DocumentRasterCodec = {
    open: async () => ({
      pageCount,
      renderPage: async () => ({ width: WIDTH, height: HEIGHT, rgba: new Uint8Array(WIDTH * HEIGHT * 4).fill(255) }),
      readEmbeddedText: async () => text,
      close: () => {},
    }),
    shrink: (image) => image,
    toJpeg: (image) => image.rgba.slice(),
    createImagePdf: async () => {
      const pages: RasterImage[] = [];
      written.push(pages);
      return {
        addPage: async (page) => {
          pages.push(page);
        },
        save: async () => new Uint8Array([1]),
      };
    },
  };
  return { codec, written };
}

const unusedReader: PageTextReader = {
  read: async () => {
    throw new Error("OCR should not be used");
  },
};

function advisorAnswering(...answers: MaskingRevisionAnswer[]) {
  const advise = jest.fn<ReturnType<MaskingRevisionAdvisor["advise"]>, Parameters<MaskingRevisionAdvisor["advise"]>>();
  for (const answer of answers) advise.mockResolvedValueOnce(answer);
  const splitRequests = jest.fn(async (instruction: string) => [instruction]);
  return { advise, splitRequests };
}

function isBlack(image: RasterImage, x: number, y: number): boolean {
  const offset = (y * image.width + x) * 4;
  return image.rgba[offset] === 0 && image.rgba[offset + 1] === 0 && image.rgba[offset + 2] === 0;
}

const document = { bytes: new Uint8Array([0]), mime: "application/pdf" as const };

describe("ReceiptMaskingRevisionService", () => {
  it("原本・今の公開領収書・今のマスク箇所の一覧・修正内容を AI に渡す", async () => {
    const { codec } = fakeCodec();
    const advisor = advisorAnswering({ requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [{ requestIndex: 0, id: 2, item: "合計金額" }], mask: [] });
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction: "合計金額のマスクを解除する" });

    const input = advisor.advise.mock.calls[0][0];
    expect(input.instruction).toBe("合計金額のマスクを解除する");
    expect(input).toMatchObject({ pageNumber: 1, pageCount: 1 });
    expect(input.lines).toEqual(["宿泊者 東京都架空区1-2-3", "合計金額 12,345円", "担当 山田太郎"]);
    expect(input.regions).toEqual([
      { id: 1, x: 50, y: 12, width: 100, height: 13, label: "住所" },
      { id: 2, x: 100, y: 37, width: 50, height: 13, label: "個人情報" },
    ]);
    expect(input.original).not.toEqual(input.masked);
  });

  it("同じ内容のページが続いても、ページの指定を区別できるよう何ページ目かを AI に渡す", async () => {
    const { codec } = fakeCodec(2);
    const empty = { requests: [{ requestIndex: 0, status: "not_on_page" as const }], unmask: [], mask: [] };
    const advisor = advisorAnswering(empty, empty);
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    await service.revise({ ...document, regions: [], instruction: "2 ページ目の担当者の氏名をマスクする" });

    expect(advisor.advise.mock.calls.map(([input]) => [input.pageNumber, input.pageCount])).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it("指示した箇所だけを解除し、指示していない箇所は位置も種類も変えない", async () => {
    const { codec, written } = fakeCodec();
    const advisor = advisorAnswering({ requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [{ requestIndex: 0, id: 2, item: "合計金額" }], mask: [] });
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    const result = await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction: "合計金額のマスクを解除する" });

    expect(result).toMatchObject({
      kind: "applied",
      regions: [ADDRESS],
      changes: [{ action: "unmask", item: "合計金額", region: AMOUNT }],
    });
    const [page] = written[0];
    expect(isBlack(page, 51, 13)).toBe(true);
    expect(isBlack(page, 110, 45)).toBe(false);
  });

  it("外した番号と同じ番号が別の場所でマスクされていても、外した箇所は塗り直さない", async () => {
    const text: PageText = { lines: [line("予約番号 AB1234", 10), line("控え AB1234567", 40)] };
    const { codec, written } = fakeCodec(1, text);
    const reservation: DocumentMaskingRegion = { page: 1, x: 0.25, y: 0.1, width: 0.25, height: 0.1, label: "予約番号" };
    const repeated: DocumentMaskingRegion = { page: 1, x: 0.15, y: 0.4, width: 0.4, height: 0.1, label: "予約番号" };
    const advisor = advisorAnswering({
      requests: [{ requestIndex: 0, status: "resolved" }],
      unmask: [{ requestIndex: 0, id: 2, item: "控えの番号" }],
      mask: [],
    });
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    const result = await service.revise({
      ...document,
      regions: [reservation, repeated],
      instruction: "控えの番号のマスクを解除する",
    });

    expect(result).toMatchObject({ kind: "applied", regions: [reservation] });
    expect(isBlack(written[0][0], 51, 11)).toBe(true);
    expect(isBlack(written[0][0], 40, 45)).toBe(false);
  });

  it("新しくマスクする箇所は原本の文字の位置から決め、既存の箇所はそのまま残す", async () => {
    const { codec, written } = fakeCodec();
    const advisor = advisorAnswering({
      requests: [{ requestIndex: 0, status: "resolved" }],
      unmask: [],
      mask: [{ requestIndex: 0, lineIndex: 2, text: "山田太郎", occurrence: 1, label: "氏名", item: "担当者の氏名" }],
    });
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    const result = await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction: "担当者の氏名をマスクする" });

    if (result.kind !== "applied") throw new Error("applied expected");
    expect(result.regions.slice(0, 2)).toEqual([ADDRESS, AMOUNT]);
    expect(result.regions).toHaveLength(3);
    expect(result.changes).toEqual([{ action: "mask", item: "担当者の氏名", region: result.regions[2] }]);
    expect(isBlack(written[0][0], 33, 69)).toBe(true);
  });

  describe("同じ行に同じ文字列が 2 回出てくるとき", () => {
    const repeated: PageText = { lines: [line("末尾1234 残高1234円", 40)] };

    function answering(occurrence: number | null): MaskingRevisionAnswer {
      return {
        requests: [{ requestIndex: 0, status: "resolved" }],
        unmask: [],
        mask: [{ requestIndex: 0, lineIndex: 0, text: "1234", occurrence, label: "カード番号", item: "カード末尾" }],
      };
    }

    it.each([
      [1, 30, 90],
      [2, 90, 30],
    ])("AI が答えた %s 番目の出現だけをマスクする", async (occurrence, maskedX, untouchedX) => {
      const { codec, written } = fakeCodec(1, repeated);
      const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisorAnswering(answering(occurrence)));

      const result = await service.revise({ ...document, regions: [], instruction: "片方だけマスクする" });

      if (result.kind !== "applied") throw new Error("applied expected");
      expect(result.regions).toHaveLength(1);
      expect(isBlack(written[0][0], maskedX, 39)).toBe(true);
      expect(isBlack(written[0][0], untouchedX, 39)).toBe(false);
    });

    it.each([null, 0, 3])("どの出現か区別できない答え（%s）のときは、画像を作らない", async (occurrence) => {
      const { codec, written } = fakeCodec(1, repeated);
      const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisorAnswering(answering(occurrence)));

      const result = await service.revise({ ...document, regions: [], instruction: "片方だけマスクする" });

      expect(result).toEqual({ kind: "unresolved" });
      expect(written).toHaveLength(0);
    });
  });

  it("続けて修正しても、前回までの修正は残る", async () => {
    const { codec } = fakeCodec();
    const advisor = advisorAnswering(
      { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [{ requestIndex: 0, id: 2, item: "合計金額" }], mask: [] },
      { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [], mask: [{ requestIndex: 0, lineIndex: 2, text: "山田太郎", occurrence: 1, label: "氏名", item: "担当者の氏名" }] },
    );
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    const first = await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction: "合計金額のマスクを解除する" });
    if (first.kind !== "applied") throw new Error("applied expected");
    const second = await service.revise({ ...document, regions: first.regions, instruction: "担当者の氏名をマスクする" });

    if (second.kind !== "applied") throw new Error("applied expected");
    expect(second.regions[0]).toEqual(ADDRESS);
    expect(second.regions).not.toContainEqual(AMOUNT);
    expect(second.regions).toHaveLength(2);
  });

  it.each([
    ["AI が何も選ばない", { requests: [{ requestIndex: 0, status: "not_on_page" as const }], unmask: [], mask: [] }],
    ["AI が箇所を選ばずに特定できたと答える", { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [], mask: [] }],
    ["変えるところが無いと答えたのに箇所を選んでいる", { requests: [{ requestIndex: 0, status: "not_on_page" as const }], unmask: [{ requestIndex: 0, id: 2, item: "合計金額" }], mask: [] }],
    ["原本に無い行番号を答える（ほかの行から探さない）", { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [], mask: [{ requestIndex: 0, lineIndex: 3, text: "山田太郎", occurrence: 1, label: "氏名" as const, item: "氏名" }] }],
    ["行番号に 0 を答える（ほかの行から探さない）", { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [], mask: [{ requestIndex: 0, lineIndex: -1, text: "山田太郎", occurrence: 1, label: "氏名" as const, item: "氏名" }] }],
    ["一覧に無い依頼の番号で、原本に見当たらない値を答える", { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [], mask: [{ requestIndex: 1, lineIndex: 2, text: "存在しない値", occurrence: 1, label: "氏名" as const, item: "氏名" }] }],
    ["今は無い箇所の id を答える", { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [{ requestIndex: 0, id: 9, item: "合計金額" }], mask: [] }],
    ["マスクする値が原本のどこにも見当たらない", { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [], mask: [{ requestIndex: 0, lineIndex: null, text: "存在しない値", occurrence: null, label: "氏名" as const, item: "氏名" }] }],
    ["マスクする値が指定した行に見当たらない（行全体は塗らない）", { requests: [{ requestIndex: 0, status: "resolved" as const }], unmask: [], mask: [{ requestIndex: 0, lineIndex: 2, text: "山田太朗", occurrence: 1, label: "氏名" as const, item: "氏名" }] }],
  ])("場所を特定できないとき（%s）は、画像を作らない", async (_, answer) => {
    const { codec, written } = fakeCodec();
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisorAnswering(answer));

    const result = await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction: "ここを直して" });

    expect(result).toEqual({ kind: "unresolved" });
    expect(written).toHaveLength(0);
  });

  it("特定できない依頼が残るページが 1 つでもあれば、ほかのページで特定できた修正も適用しない", async () => {
    const { codec, written } = fakeCodec(2);
    const advisor = advisorAnswering(
      { requests: [{ requestIndex: 0, status: "resolved" }], unmask: [{ requestIndex: 0, id: 2, item: "合計金額" }], mask: [] },
      { requests: [{ requestIndex: 0, status: "unresolved" }], unmask: [], mask: [] },
    );
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    const result = await service.revise({
      ...document,
      regions: [ADDRESS, AMOUNT],
      instruction: "1 ページ目の合計金額のマスクを解除し、2 ページ目の担当者をマスクする",
    });

    expect(result).toEqual({ kind: "unresolved" });
    expect(written).toHaveLength(0);
  });

  it("修正内容に関係しないページがあっても、特定できたページの修正は適用する", async () => {
    const { codec } = fakeCodec(2);
    const advisor = advisorAnswering(
      { requests: [{ requestIndex: 0, status: "resolved" }], unmask: [{ requestIndex: 0, id: 2, item: "合計金額" }], mask: [] },
      { requests: [{ requestIndex: 0, status: "not_on_page" }], unmask: [], mask: [] },
    );
    const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

    const result = await service.revise({
      ...document,
      regions: [ADDRESS, AMOUNT],
      instruction: "1 ページ目の合計金額のマスクを解除する",
    });

    expect(result).toMatchObject({ kind: "applied", regions: [ADDRESS] });
  });

  describe("1 つの修正内容に複数の依頼があるとき", () => {
    const instruction = "合計金額のマスクを解除し、担当者の電話番号をマスクする";
    const requests = ["合計金額のマスクを解除する", "担当者の電話番号をマスクする"];
    const unmaskAmount = { requestIndex: 0, id: 2, item: "合計金額" };

    function answering(statuses: [MaskingRequestPageStatus, MaskingRequestPageStatus][]) {
      const advisor = advisorAnswering(
        ...statuses.map(
          (page): MaskingRevisionAnswer => ({
            requests: page.map((status, requestIndex) => ({ requestIndex, status })),
            unmask: page[0] === "resolved" ? [unmaskAmount] : [],
            mask: [],
          }),
        ),
      );
      advisor.splitRequests.mockResolvedValue(requests);
      return advisor;
    }

    it("修正内容を 1 度だけ依頼に分け、すべてのページに同じ一覧を渡す", async () => {
      const { codec } = fakeCodec(2);
      const advisor = answering([
        ["resolved", "not_on_page"],
        ["not_on_page", "not_on_page"],
      ]);
      const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

      await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction });

      expect(advisor.splitRequests.mock.calls).toEqual([[instruction]]);
      expect(advisor.advise.mock.calls.map(([input]) => input.requests)).toEqual([requests, requests]);
    });

    it("どのページにも見当たらない依頼が残れば、特定できた依頼も適用しない", async () => {
      const { codec, written } = fakeCodec(2);
      const service = new ReceiptMaskingRevisionService(
        codec,
        unusedReader,
        answering([
          ["resolved", "not_on_page"],
          ["not_on_page", "not_on_page"],
        ]),
      );

      const result = await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction });

      expect(result).toEqual({ kind: "unresolved" });
      expect(written).toHaveLength(0);
    });

    it("求められた状態にもうなっている依頼は満たされたものとして、残りの依頼を適用する", async () => {
      const { codec } = fakeCodec(2);
      const service = new ReceiptMaskingRevisionService(
        codec,
        unusedReader,
        answering([
          ["resolved", "not_on_page"],
          ["not_on_page", "already_satisfied"],
        ]),
      );

      const result = await service.revise({ ...document, regions: [ADDRESS, AMOUNT], instruction });

      expect(result).toMatchObject({ kind: "applied", regions: [ADDRESS] });
    });

    it("依頼が 1 件も読み取れなければ、ページを見ずに特定できなかったことにする", async () => {
      const { codec, written } = fakeCodec();
      const advisor = advisorAnswering();
      advisor.splitRequests.mockResolvedValue([]);
      const service = new ReceiptMaskingRevisionService(codec, unusedReader, advisor);

      const result = await service.revise({ ...document, regions: [ADDRESS], instruction: "よろしくお願いします" });

      expect(result).toEqual({ kind: "unresolved" });
      expect(advisor.advise).not.toHaveBeenCalled();
      expect(written).toHaveLength(0);
    });
  });
});
