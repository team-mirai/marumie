import type { ResearchFundCategoryTotal } from "@/shared/research-fund/aggregation";

const NODE = { width: 12, leftX: 30, rightX: 400, gap: 4 } as const;
const BODY = { top: 8, height: 160 } as const;
const VIEW = { width: NODE.rightX + NODE.width, height: BODY.top + BODY.height } as const;

const LABEL = { lineHeight: 14, gap: 2, minHeight: 200 } as const;

function minHeightFor(labelCount: number): number {
  const needed = Math.max(0, labelCount - 1) * (LABEL.lineHeight + LABEL.gap) + LABEL.lineHeight;
  return Math.max(LABEL.minHeight, needed);
}

interface SankeyRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ResearchFundSankeyBand {
  key: string;
  label: string;
  kind: ResearchFundCategoryTotal["kind"];
  amount: number;
  ribbon: string;
  node: SankeyRect;
  labelTopPercent: number;
}

interface ResearchFundSankeyLayout {
  viewBox: string;
  minHeight: number;
  grantNode: SankeyRect;
  grantLabelLeftPercent: number;
  bands: ResearchFundSankeyBand[];
}

function ribbon(leftY: number, leftHeight: number, rightY: number, rightHeight: number): string {
  const [x1, x2] = [NODE.leftX + NODE.width, NODE.rightX];
  const [c1, c2] = [x1 + (x2 - x1) * 0.4, x1 + (x2 - x1) * 0.6];
  return [
    `M ${x1} ${leftY}`,
    `C ${c1} ${leftY}, ${c2} ${rightY}, ${x2} ${rightY}`,
    `L ${x2} ${rightY + rightHeight}`,
    `C ${c2} ${rightY + rightHeight}, ${c1} ${leftY + leftHeight}, ${x1} ${leftY + leftHeight}`,
    "Z",
  ].join(" ");
}

export function spreadLabelCenters(
  centers: readonly number[],
  minSpacing: number,
  range: { min: number; max: number },
): number[] {
  const span = range.max - range.min;
  if (centers.length > 1 && minSpacing * (centers.length - 1) > span) {
    return centers.map((_, index) => range.min + (span * index) / (centers.length - 1));
  }

  const spread = [...centers];
  for (let index = 0; index < spread.length; index++) {
    const floor = index === 0 ? range.min : spread[index - 1] + minSpacing;
    spread[index] = Math.max(spread[index], floor);
  }
  for (let index = spread.length - 1; index >= 0; index--) {
    const ceiling = index === spread.length - 1 ? range.max : spread[index + 1] - minSpacing;
    spread[index] = Math.min(spread[index], ceiling);
  }
  return spread;
}

export function layoutResearchFundSankey(
  granted: number,
  categories: readonly ResearchFundCategoryTotal[],
): ResearchFundSankeyLayout | null {
  const drawn = categories.map((category) => Math.max(0, category.totalAmount));
  const total = drawn.reduce((sum, amount) => sum + amount, 0);
  if (granted <= 0 || total <= 0) return null;

  const leftScale = BODY.height / total;
  const rightScale = (BODY.height - NODE.gap * Math.max(0, categories.length - 1)) / total;
  let leftOffset = BODY.top;
  let rightOffset = BODY.top;
  const bands = categories.map((category, index) => {
    const [leftHeight, height] = [drawn[index] * leftScale, drawn[index] * rightScale];
    const [leftY, y] = [leftOffset, rightOffset];
    leftOffset += leftHeight;
    rightOffset += height + NODE.gap;
    return {
      key: category.key,
      label: category.label,
      kind: category.kind,
      amount: category.totalAmount,
      ribbon: ribbon(leftY, leftHeight, y, height),
      node: { x: NODE.rightX, y, width: NODE.width, height },
    };
  });
  const minHeight = minHeightFor(bands.length);
  const edgePercent = (LABEL.lineHeight / 2 / minHeight) * 100;
  const labelTops = spreadLabelCenters(
    bands.map((band) => ((band.node.y + band.node.height / 2) / VIEW.height) * 100),
    ((LABEL.lineHeight + LABEL.gap) / minHeight) * 100,
    { min: edgePercent, max: 100 - edgePercent },
  );

  return {
    viewBox: `0 0 ${VIEW.width} ${VIEW.height}`,
    minHeight,
    grantNode: { x: NODE.leftX, y: BODY.top, width: NODE.width, height: BODY.height },
    grantLabelLeftPercent: (NODE.leftX / VIEW.width) * 100,
    bands: bands.map((band, index) => ({ ...band, labelTopPercent: labelTops[index] })),
  };
}
