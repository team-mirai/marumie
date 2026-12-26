import { renderToStaticMarkup } from "react-dom/server";
import NotFound, { metadata } from "@/app/not-found";

describe("NotFound (/not-found)", () => {
  it("適切な metadata が設定されている", () => {
    expect(metadata.title).toBe("ページが見つかりません");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("見つからない旨のメッセージとトップページへのリンクが含まれるUIを返す", () => {
    const html = renderToStaticMarkup(<NotFound />);

    expect(html).toContain("ページが見つかりません");
    expect(html).toContain("お探しのページは存在しないか、移動または削除された可能性があります。");
    expect(html).toContain("トップページへ戻る");
    expect(html).toContain('href="/"');
  });

  it("技術用語の「404」は画面に出さない", () => {
    expect(renderToStaticMarkup(<NotFound />)).not.toContain("404");
  });
});
