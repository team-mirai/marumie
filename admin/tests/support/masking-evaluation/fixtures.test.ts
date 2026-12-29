import type { TextChar } from "@/server/contexts/research-fund/domain/models/page-text";
import { buildPersonalInfoTextSelectionPrompt } from "@/server/contexts/research-fund/domain/services/personal-info-masking-prompt";
import { PdfiumDocumentRasterCodec } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-document-raster-codec";
import { MASKING_CRITERIA_ITEMS, matchesCriterion, promptCriteria } from "./criteria";
import { loadTruthDocuments, readFixture, type TruthBox } from "./truth";

const documents = loadTruthDocuments();
const bullets = promptCriteria(buildPersonalInfoTextSelectionPrompt());

describe("マスクを測る架空の領収書", () => {
  it.each(bullets.map((bullet) => [bullet.text, bullet] as const))(
    "プロンプトの項目「%s」が、少なくとも 1 枚に出てくる",
    (_text, bullet) => {
      const criteria = MASKING_CRITERIA_ITEMS.filter((item) => matchesCriterion(item, bullet));
      expect(criteria).toHaveLength(1);
      const runs = documents.flatMap(({ pages }) => pages.flatMap((page) => page.runs));
      expect(
        runs.some((run) => run.item === criteria[0].id && run.expect === criteria[0].expect),
      ).toBe(true);
    },
  );

  it("プロンプトから無くなった項目が、対応表に残っていない", () => {
    const stale = MASKING_CRITERIA_ITEMS.filter(
      (item) => !bullets.some((bullet) => matchesCriterion(item, bullet)),
    );
    expect(stale).toEqual([]);
  });

  it("印に書かれた項目は、すべて対応表にあり、塗る・塗らないも一致する", () => {
    const known = new Map(MASKING_CRITERIA_ITEMS.map(({ id, expect: value }) => [id, value]));
    for (const { pages } of documents)
      for (const run of pages.flatMap((page) => page.runs))
        if (run.item !== undefined) expect([run.item, known.get(run.item)]).toEqual([run.item, run.expect]);
  });

  it("どちらでもよい値には、決まっていないことが書かれている", () => {
    for (const { pages } of documents)
      for (const run of pages.flatMap((page) => page.runs))
        if (run.expect === "either") expect(run.why).toBeTruthy();
  });

  it.each(documents.map((document) => [document.id, document] as const))(
    "%s の正解のページ数と文字の位置が、書類と合っている",
    async (_id, truth) => {
      const source = await new PdfiumDocumentRasterCodec().open({
        bytes: readFixture(truth),
        mime: truth.mime,
      });
      try {
        expect(source.pageCount).toBe(truth.pages.length);
        for (const [index, page] of truth.pages.entries()) {
          const image = await source.renderPage(index);
          expect(image.width / image.height).toBeCloseTo(page.width / page.height, 2);
          const embedded = (await source.readEmbeddedText(index)).lines.flatMap((line) => line.chars);
          if (!truth.embeddedText) {
            expect(embedded).toEqual([]);
            continue;
          }
          const misplaced = page.runs.flatMap((run) =>
            Array.from(run.text).filter(
              (char, position) =>
                !embedded.some((found) => isSameChar(found, char, run.boxes[position], image)),
            ),
          );
          expect(misplaced).toEqual([]);
        }
      } finally {
        source.close();
      }
    },
  );
});

function isSameChar(
  found: TextChar,
  char: string,
  [x, y, width, height]: TruthBox,
  image: { width: number; height: number },
): boolean {
  if (found.text.normalize("NFKC") !== char.normalize("NFKC")) return false;
  const centerX = (found.box.x + found.box.width / 2) / image.width;
  const centerY = (found.box.y + found.box.height / 2) / image.height;
  return (
    Math.abs(centerX - (x + width / 2)) < 0.004 && Math.abs(centerY - (y + height / 2)) < 0.004
  );
}
