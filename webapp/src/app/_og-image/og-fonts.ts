import "server-only";

interface OgFont {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 700 | 800 | 900;
  style: "normal";
}

export const OG_FONT_JP = "Noto Sans JP";
export const OG_FONT_NUM = "Poppins";

// why: satori は woff2 を読めず、next/font で読み込んだフォントも渡せない。
// Google Fonts は User-Agent を付けずに CSS を頼むと TrueType の URL を返す
async function loadGoogleFont(
  family: string,
  weight: OgFont["weight"],
  text: string,
): Promise<OgFont> {
  const params = new URLSearchParams({ family: `${family}:wght@${weight}`, text });
  const css = await fetch(`https://fonts.googleapis.com/css2?${params}`, { cache: "force-cache" });
  if (!css.ok)
    throw new Error(
      `Google Fonts の CSS を取得できませんでした（${family} ${weight}: ${css.status}）`,
    );
  const url = (await css.text()).match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
  if (!url)
    throw new Error(`Google Fonts の CSS にフォントの URL がありません（${family} ${weight}）`);
  const font = await fetch(url, { cache: "force-cache" });
  if (!font.ok)
    throw new Error(`フォントを取得できませんでした（${family} ${weight}: ${font.status}）`);
  return { name: family, data: await font.arrayBuffer(), weight, style: "normal" };
}

export async function loadOgFonts(text: string): Promise<OgFont[]> {
  const chars = [...new Set(text)].join("");
  return await Promise.all([
    loadGoogleFont(OG_FONT_JP, 700, chars),
    loadGoogleFont(OG_FONT_JP, 800, chars),
    loadGoogleFont(OG_FONT_JP, 900, chars),
    loadGoogleFont(OG_FONT_NUM, 700, "0123456789,"),
  ]);
}
