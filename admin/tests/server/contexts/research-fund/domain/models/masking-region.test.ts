import { DocumentMaskingRegionPolicy, mergeMaskingRegions } from "@/server/contexts/research-fund/domain/models/masking-region";

describe("DocumentMaskingRegionPolicy", () => {
  it("ページ画像の画素の位置を、1 始まりのページ番号と、幅・高さに対する割合に直す", () => {
    expect(
      DocumentMaskingRegionPolicy.fromPageImage(
        { x: 100, y: 50, width: 200, height: 25, label: "住所" },
        { width: 1000, height: 500 },
        1,
      ),
    ).toEqual({ page: 2, x: 0.1, y: 0.1, width: 0.2, height: 0.05, label: "住所" });
  });

  it("種類を重複なく、出てくる順に返す", () => {
    const at = { page: 1, x: 0, y: 0, width: 0.1, height: 0.1 };

    expect(
      DocumentMaskingRegionPolicy.labels([
        { ...at, label: "住所" },
        { ...at, label: "電話番号" },
        { ...at, label: "住所" },
      ]),
    ).toEqual(["住所", "電話番号"]);
    expect(DocumentMaskingRegionPolicy.labels([])).toEqual([]);
  });
});

describe("DocumentMaskingRegionPolicy.onPage", () => {
  it("そのページの箇所だけを、ページ画像の画素に直す（端は外側へ丸める）", () => {
    const regions = [
      { page: 1, x: 0.25, y: 0.125, width: 0.5, height: 0.125, label: "住所" as const },
      { page: 2, x: 0, y: 0, width: 1, height: 1, label: "電話番号" as const },
    ];

    expect(DocumentMaskingRegionPolicy.onPage(regions, 0, { width: 200, height: 100 })).toEqual([
      { x: 50, y: 12, width: 100, height: 13, label: "住所" },
    ]);
  });

  it("画素の位置から直した箇所は、画素に戻しても元の位置と大きさのまま", () => {
    const image = { width: 100, height: 100 };
    const original = { x: 29, y: 20, width: 20, height: 10, label: "氏名" as const };
    const stored = DocumentMaskingRegionPolicy.fromPageImage(original, image, 0);

    expect(DocumentMaskingRegionPolicy.onPage([stored], 0, image)).toEqual([original]);
  });
});

describe("mergeMaskingRegions", () => {
  const box = (x: number, width: number, label: "予約番号" | "書類番号") => ({ x, y: 10, width, height: 20, label });

  it("既にある箇所に収まるものは足さない", () => {
    const whole = box(0, 100, "書類番号");
    expect(mergeMaskingRegions([whole], [box(0, 40, "予約番号"), whole])).toEqual([whole]);
  });

  it("既にある箇所を覆うものは置き換え、離れたものは足す（外したときに下から別のマスクが出ないように）", () => {
    const wide = box(0, 100, "予約番号");
    const apart = box(200, 40, "予約番号");
    expect(mergeMaskingRegions([box(0, 40, "書類番号")], [wide, apart])).toEqual([wide, apart]);
  });
});
