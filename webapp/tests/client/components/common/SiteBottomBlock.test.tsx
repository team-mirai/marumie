import { renderToStaticMarkup } from "react-dom/server";
import SiteBottomBlock from "@/client/components/common/SiteBottomBlock";

describe("SiteBottomBlock", () => {
  const html = renderToStaticMarkup(<SiteBottomBlock />);

  it("一言コメントの帯は v9 の文言にし、絵文字は読み上げない", () => {
    expect(html).toContain(
      "少しずつ進んでいますがまだまだです。今後も改善を続けます<span aria-hidden=\"true\">🏃🏃‍♀️</span>",
    );
    expect(html).toContain(
      "新たに議員の調研費の公開を開始しました。政治資金の徹底的な透明化に向けて、国民の皆さまとともに着実に歩んでまいります。詳しくは<a ",
    );
    expect(html).toContain("</a>をお読みください。</p>");
  });

  it("帯の本文の「こちらのnote」は調研費の公開を説明する note へのリンクで、別タブで開くことを読み上げる", () => {
    expect(html).toMatch(
      /<a href="https:\/\/note\.com\/team_mirai_jp\/n\/na4db4abee5c8" target="_blank" rel="noopener noreferrer" class="font-bold text-gray-800 underline">こちらのnote<span class="sr-only">（別タブで開きます）<\/span><svg [^>]*aria-hidden="true"/,
    );
    expect(html).not.toContain("note.com/preview");
  });

  it("帯の本文は議員ページでも text-wrap: pretty を付けない（Safari で右端まで届かずに折り返すため）", () => {
    const member = renderToStaticMarkup(<SiteBottomBlock notesVariant="member" />);
    expect(member).toMatch(/<p class="[^"]*font-japanese">新たに議員の調研費/);
    expect(member).not.toContain("pretty");
  });

  it("一言コメントの帯の文字は見出し PC 26px・SP 20px、本文 PC 18px・SP 14px", () => {
    expect(html).toMatch(/<h2 class="[^"]*text-\[20px\] min-\[641px\]:text-\[26px\]/);
    expect(html).toMatch(/<p class="[^"]*text-\[14px\] min-\[641px\]:text-\[18px\]/);
  });

  it("一言コメントの帯の見出しは v9 の描画に合わせ、トップ以外は 900、トップは 700", () => {
    expect(html).toMatch(/<h2 class="[^"]*font-black/);
    const home = renderToStaticMarkup(<SiteBottomBlock layout="home" />);
    expect(home).toMatch(/<h2 class="[^"]*font-bold/);
    expect(home).not.toMatch(/<h2 class="[^"]*font-black/);
  });

  it("帯とカード3枚の間に、導入希望のフォームへのボタンが付いたオープンソースの案内を出す", () => {
    const band = html.indexOf("少しずつ進んでいますがまだまだです");
    const oss = html.indexOf("まる見え政治資金を使いたい");
    const cards = html.indexOf("政治とカネ解決に向けて");
    expect(band).toBeLessThan(oss);
    expect(oss).toBeLessThan(cards);
    expect(html).toContain('href="https://forms.gle/sPx3jFbYCSRamqEE6"');
  });

  it("ABOUT カードの説明は「政治とカネ解決に向けて」", () => {
    expect(html).toContain("政治とカネ解決に向けて");
    expect(html).not.toContain("4つの特徴");
  });

  it("データについては出典と免責事項の2項目で、調研費の説明は出典の末尾にまとめる", () => {
    expect(html).toContain("データの出典");
    expect(html).toContain(
      "また、所属する国会議員の調研費（調査研究広報滞在費）は、議員ごとの公開対象期間において、仕訳が完了した支出を掲載しています。",
    );
    expect(html).not.toContain("2026年2月の当選以降");
    expect(html).toContain("「政治資金収支報告書」「選挙運動費用収支報告書」並びに「調査研究広報滞在費に係る使途等報告書」");
    expect(html).not.toContain("まる見え政治資金について");
    expect(html).not.toContain("調査研究費について");
    expect(html).not.toContain("アクションボード");
    expect(html).not.toContain("一層踏み込んだ公開を目指してまいります");
  });

  it("下層ページでは「公開の範囲と出典」の見出しを付けない", () => {
    expect(html).not.toContain("公開の範囲と出典");
  });

  it("トップでは「データについて」の小見出しと「公開の範囲と出典」の見出しを付ける", () => {
    const home = renderToStaticMarkup(<SiteBottomBlock notesVariant="home" />);
    expect(home).toContain("公開の範囲と出典");
    expect(home).toContain('aria-label="データについて"');
    expect(home).toContain("議員ごとの公開対象期間において、仕訳が完了した支出を掲載しています。");
    expect(home).not.toContain("2026年2月の当選以降");
  });
});

describe("SiteBottomBlock（帯の差し替え）", () => {
  it("band を渡すと先頭の帯を差し替える", () => {
    const html = renderToStaticMarkup(<SiteBottomBlock band={<p>差し替えた帯</p>} />);
    expect(html).toContain("差し替えた帯");
    expect(html).not.toContain("少しずつ進んでいますがまだまだです");
    expect(html).toContain("まる見え政治資金を使いたい");
    expect(html).toContain("政治とカネ解決に向けて");
  });
});
