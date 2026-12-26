import { EMBEDDED_TEXT_MIN_CHARS, type PageText, PageTextPolicy } from "@/server/contexts/research-fund/domain/models/page-text";

function textOf(...lines: string[]): PageText {
  return {
    lines: lines.map((line) => ({
      chars: Array.from(line).map((char) => ({ text: char, box: { x: 0, y: 0, width: 1, height: 1 } })),
    })),
  };
}

describe("PageTextPolicy", () => {
  it("行の文字列は文字をつなげたもの", () => {
    expect(PageTextPolicy.lineText(textOf("TEL 03-1111").lines[0])).toBe("TEL 03-1111");
  });

  it(`空白以外の文字が ${EMBEDDED_TEXT_MIN_CHARS} 文字以上あれば、PDF に埋め込まれた文字を使う`, () => {
    expect(PageTextPolicy.isEmbeddedTextUsable(textOf("12345", "67890"))).toBe(true);
  });

  it("文字が無いか少ないページ（スキャンした PDF など）は、埋め込まれた文字を使わず OCR で読み取る", () => {
    expect(PageTextPolicy.isEmbeddedTextUsable({ lines: [] })).toBe(false);
    expect(PageTextPolicy.isEmbeddedTextUsable(textOf("1 / 2", "    ", "     3"))).toBe(false);
  });
});
