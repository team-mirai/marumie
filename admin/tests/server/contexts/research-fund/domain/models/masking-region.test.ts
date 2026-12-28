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
