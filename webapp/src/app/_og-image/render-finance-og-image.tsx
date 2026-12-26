import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { toSankeyFlow } from "@/client/lib/sankey-flow";
import { GREEN, RED, type SankeyLayoutOptions, layoutSankey } from "@/client/lib/sankey-layout";
import { type OgFace, OgFinanceCard, type OgHeadingVariant } from "@/app/_og-image/og-finance-card";
import { loadOgFonts } from "@/app/_og-image/og-fonts";
import { OG_HEIGHT, OG_WIDTH, TOP_OG_IMAGE_PATH, ogPatternIndex } from "@/app/_og-image/og-frame";
import { type OgBox, fitSankeyToBox } from "@/app/_og-image/og-sankey";
import { SANKEY_UNUSED_LABEL, type SankeyData } from "@/types/sankey";

const OG_IMAGE_HEADERS = {
  "Content-Type": "image/png",
  "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=86400",
};

interface OgChartConfig {
  box: OgBox;
  labelBottomLimit: number;
  labelScale: number;
  flow: Parameters<typeof toSankeyFlow>[1];
  titles: Pick<SankeyLayoutOptions, "inTitle" | "outTitle">;
  totalLabels: [string, string];
}

const POLITICAL_FUND = {
  flow: {},
  titles: { inTitle: "収入", outTitle: "支出・残高" },
  totalLabels: ["収入", "支出"],
} satisfies Pick<OgChartConfig, "flow" | "titles" | "totalLabels">;

const CHART: Record<OgHeadingVariant, OgChartConfig> = {
  party: {
    ...POLITICAL_FUND,
    box: { x: 64, y: 170, width: 1072, height: 360 },
    labelBottomLimit: 468,
    labelScale: 1.3,
  },
  group: {
    ...POLITICAL_FUND,
    box: { x: 64, y: 186, width: 1072, height: 344 },
    labelBottomLimit: 468,
    labelScale: 1.3,
  },
  member: {
    flow: { balanceLabel: SANKEY_UNUSED_LABEL, groupExpensesAs: "支出" },
    titles: { inTitle: "支給", outTitle: "支出・未使用" },
    totalLabels: ["支給", "支出"],
    box: { x: 64, y: 172, width: 1072, height: 358 },
    labelBottomLimit: 452,
    labelScale: 1.5,
  },
};
const LABEL_OFFSET = 24;
const COLUMN_RIGHT_LIMIT = 990;
const FADE_TOP: [number, number, number] = [132, 168, 196];

interface FinanceOgImageInput {
  key: string;
  variant: OgHeadingVariant;
  face: OgFace;
  title: string;
  sankey: SankeyData;
  totals: { in: number; out: number };
}

export function splitOgTitle(title: string): { name: string; suffix: string } {
  const cut = title.lastIndexOf("の");
  return cut > 0
    ? { name: title.slice(0, cut), suffix: title.slice(cut) }
    : { name: title, suffix: "" };
}

const PHOTO_MAX_SIZE = 512;

// why: satori は WebP を読めない
export async function ogPhotoDataUri(bytes: Uint8Array): Promise<string | null> {
  const starts = (sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
  const toUri = (mime: string, data: Uint8Array) =>
    `data:${mime};base64,${Buffer.from(data).toString("base64")}`;
  if (starts([0x89, 0x50, 0x4e, 0x47])) return toUri("image/png", bytes);
  if (starts([0xff, 0xd8, 0xff])) return toUri("image/jpeg", bytes);
  const isWebp = starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8);
  if (!isWebp) return null;
  try {
    const png = await sharp(bytes)
      .resize(PHOTO_MAX_SIZE, PHOTO_MAX_SIZE, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return toUri("image/png", png);
  } catch (error) {
    console.error("og-image photo conversion error:", error);
    return null;
  }
}

const readPublic = (path: string) => readFile(join(process.cwd(), "public", path));

export async function renderFinanceOgImage(input: FinanceOgImageInput): Promise<Response | null> {
  const chart = CHART[input.variant];
  const flow = toSankeyFlow(input.sankey, chart.flow);
  if (flow.incomes.length === 0 && flow.expenses.length === 0 && !flow.balance) return null;
  const layout = layoutSankey(flow, {
    ...chart.titles,
    nameOnly: true,
    labelScale: chart.labelScale,
  });
  const sankey = fitSankeyToBox(layout, chart.box, {
    labelBottomLimit: chart.labelBottomLimit,
    labelOffset: LABEL_OFFSET,
    columnRightLimit: COLUMN_RIGHT_LIMIT,
    fadeTop: FADE_TOP,
  });
  const totals = [
    { label: chart.totalLabels[0], color: GREEN, yen: input.totals.in },
    { label: chart.totalLabels[1], color: RED, yen: input.totals.out },
  ];

  const { name, suffix } = splitOgTitle(input.title);
  const text = [
    input.title,
    "まる見え政治資金億万円",
    ...totals.map((t) => t.label),
    ...sankey.texts.map((t) => t.text),
  ].join("");
  const [fonts, logo] = await Promise.all([
    loadOgFonts(text),
    readPublic("logos/team-mirai-logo.svg"),
  ]);
  const logoSrc = `data:image/svg+xml;base64,${logo.toString("base64")}`;

  const image = new ImageResponse(
    <OgFinanceCard
      pattern={ogPatternIndex(input.key)}
      variant={input.variant}
      face={input.face}
      name={name}
      suffix={suffix}
      totals={totals}
      sankey={sankey}
      logoSrc={logoSrc}
    />,
    { width: OG_WIDTH, height: OG_HEIGHT, fonts },
  );
  // why: ImageResponse は本文を読むまで描画しないので、描き終えてから返さないと失敗を呼び出し側で拾えない
  const body = await image.arrayBuffer();
  return new Response(body, { status: 200, headers: OG_IMAGE_HEADERS });
}

export async function topOgImageResponse(): Promise<Response> {
  const body = await readPublic(TOP_OG_IMAGE_PATH.slice(1));
  return new Response(new Uint8Array(body), { status: 200, headers: OG_IMAGE_HEADERS });
}
