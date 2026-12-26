import { parse } from "node-html-parser";
import { renderToStaticMarkup } from "react-dom/server";
import HomeSectionHeading from "@/client/components/home/HomeSectionHeading";

describe("HomeSectionHeading", () => {
  const document = parse(
    renderToStaticMarkup(
      <HomeSectionHeading id="members" title="所属議員の調研費" description="説明文" />,
    ),
  );
  const heading = document.querySelector("h2#members");

  it("見出しは 900 の太さで描く", () => {
    expect(heading?.text).toBe("所属議員の調研費");
    expect(heading?.classList.contains("font-black")).toBe(true);
  });

  it("書体は指定せず、ページ全体の指定（Noto Sans JP が先頭）を引き継ぐ", () => {
    // why: ヒラギノは W6 より太い字形が Mac に無く、900 を指定しても細く描かれる
    const className = heading?.getAttribute("class") ?? "";
    expect(className).not.toContain("font-family");
    expect(className).not.toContain("Hiragino");
  });

  it("見出しは画面に入るときに下からせり上がり、説明文はフェードインする（v9 の mask）", () => {
    expect(heading?.getAttribute("data-reveal")).toBe("mask");
    expect(heading?.querySelector(".reveal-line > span")?.text).toBe("所属議員の調研費");
    expect(document.querySelector("p")?.getAttribute("data-reveal")).toBe("true");
  });
});
