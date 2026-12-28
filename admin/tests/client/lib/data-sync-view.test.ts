import { dataSyncHref, parseDataSyncView } from "@/client/lib/data-sync-view";

describe("parseDataSyncView", () => {
  it("指定が無ければ、調査研究費の書き出しを開く", () => {
    expect(parseDataSyncView({})).toEqual({ direction: "export", kind: "research-fund" });
  });

  it("指定どおりの操作とデータの種類を開く", () => {
    expect(parseDataSyncView({ direction: "import", kind: "political-fund" })).toEqual({
      direction: "import",
      kind: "political-fund",
    });
  });

  it("知らない値や複数の値は既定に戻す", () => {
    expect(parseDataSyncView({ direction: "delete", kind: ["political-fund"] })).toEqual({
      direction: "export",
      kind: "research-fund",
    });
  });
});

describe("dataSyncHref", () => {
  it("操作とデータの種類をクエリに載せる", () => {
    expect(dataSyncHref({ direction: "import", kind: "research-fund" })).toBe(
      "/data-sync?direction=import&kind=research-fund",
    );
  });
});
