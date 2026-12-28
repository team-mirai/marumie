import { DocumentMaskingRegionPolicy } from "@/server/contexts/research-fund/domain/models/masking-region";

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
});
