import { SANKEY_PREVIOUS_BALANCE_LABEL, type SankeyFlow } from "@/client/lib/sankey-flow";
import {
  estimateTextWidth,
  formatSankeyAmount,
  GRAY,
  GREEN,
  HUB_COLOR,
  IN_TITLE_COLOR,
  INK,
  MUTED,
  outTitleSpans,
  RED,
  type SankeyBandLayout,
  type SankeyHeaderLayout,
  type SankeyLabelLayout,
  type SankeyLabelText,
  type SankeyLayout,
  type SankeyNodeLayout,
  sankeyPill,
} from "@/client/lib/sankey-layout";
import { formatSankeyPercentage } from "@/client/lib/sankey-percentage";

const SANKEY_SP_WIDTH = 400;

const LABEL_MAX_CHARS = 8;

const LABEL_GAP = 6;

const MIN_BAND = 3;

export interface SankeySpLayoutOptions {
  inTitle: string;
  outTitle: string;
  heightScale?: number;
}

export function wrapSankeySpLabel(label: string, max: number): string[] {
  if (label.length <= max) return [label];
  const plus = label.indexOf("+");
  const cut = plus > 0 && plus < label.length - 1 && plus < max ? plus + 1 : max;
  const first = label.slice(0, cut);
  const rest = label.slice(cut);
  return [first, rest.length > max ? `${rest.slice(0, max - 1)}…` : rest];
}

interface SpColumnNode {
  key: string;
  label: string;
  value: number;
  color: string;
  bandOpacity: number;
  y: number;
  height: number;
}

function curve(x1: number, a1: number, b1: number, x2: number, a2: number, b2: number): string {
  const m = (x1 + x2) / 2;
  return `M${x1} ${a1}C${m} ${a1} ${m} ${a2} ${x2} ${a2}L${x2} ${b2}C${m} ${b2} ${m} ${b1} ${x1} ${b1}Z`;
}

function fitSankeySpLabel(label: string, fontSize: number, maxWidth: number): string {
  if (estimateTextWidth(label, fontSize) <= maxWidth) return label;
  const chars = [...label];
  for (let n = chars.length - 1; n > 0; n--) {
    const text = `${chars.slice(0, n).join("")}…`;
    if (estimateTextWidth(text, fontSize) <= maxWidth) return text;
  }
  return "…";
}

export function layoutSankeySp(
  flow: SankeyFlow,
  options: SankeySpLayoutOptions,
  alternatives: SankeyFlow[] = [],
): SankeyLayout {
  if (alternatives.length === 0) return buildSankeySp(flow, options, 0, 0);
  const all = [flow, ...alternatives];
  const top = Math.max(...all.map((f) => buildSankeySp(f, options, 0, 0).hub.y));
  const height = Math.max(...all.map((f) => buildSankeySp(f, options, top, 0).height));
  return buildSankeySp(flow, options, top, height);
}

function buildSankeySp(
  flow: SankeyFlow,
  options: SankeySpLayoutOptions,
  minTop: number,
  minHeight: number,
): SankeyLayout {
  const heightScale = options.heightScale ?? 1;
  const W = SANKEY_SP_WIDTH;
  const TOP = 34;
  const HUB = 320 * heightScale;
  const NW = 12;
  const HW = 8;
  const compact = heightScale < 1;
  const X = compact ? { L: 0, H: 112, R: 196 } : { L: 0, H: 136, R: 246 };
  const outTotal =
    flow.expenses.reduce((sum, item) => sum + item.value, 0) + (flow.balance?.value ?? 0);
  const scale = Math.max(flow.total, outTotal);
  const PX = scale > 0 ? HUB / scale : 0;
  const LHN = compact ? 14 : 16;
  const LHA = compact ? 13 : 16;
  const FN = compact ? 13 : 14;
  const FA = compact ? 10.5 : 11;

  const pctBase = flow.total > 0 ? flow.total : outTotal;
  const pct = (v: number) => formatSankeyPercentage(v, pctBase) || "0%";

  const node = (
    key: string,
    label: string,
    value: number,
    color: string,
    bandOpacity: number,
  ): SpColumnNode => ({ key, label, value, color, bandOpacity, y: 0, height: 0 });
  const lefts = flow.incomes.map((item, i) =>
    item.label === SANKEY_PREVIOUS_BALANCE_LABEL
      ? node(`i${i}`, item.label, item.value, GRAY, 0.18)
      : node(`i${i}`, item.label, item.value, GREEN, 0.22),
  );
  const rights = flow.expenses.map((item, i) => node(`o${i}`, item.label, item.value, RED, 0.16));
  if (flow.balance) rights.push(node("cash", flow.balance.label, flow.balance.value, GRAY, 0.18));

  const labelHeight = (n: SpColumnNode, oneLine: boolean) =>
    oneLine ? LHN + 3 : wrapSankeySpLabel(n.label, LABEL_MAX_CHARS).length * LHN + LHA;
  const nodeHeight = (n: SpColumnNode) => Math.max(n.value * PX, 2);
  const slot = (n: SpColumnNode, oneLine: boolean) =>
    Math.max(nodeHeight(n), labelHeight(n, oneLine));
  const columnHeight = (arr: SpColumnNode[], gap: number, oneLine: boolean) =>
    arr.reduce((sum, n) => sum + slot(n, oneLine), 0) + gap * Math.max(arr.length - 1, 0);
  const gapL = lefts.length > 1 ? LABEL_GAP : 0;
  const gapR = rights.length > 4 ? LABEL_GAP : 12;
  const sumL = columnHeight(lefts, gapL, false);
  const sumR = columnHeight(rights, gapR, compact);
  const HT = Math.max(TOP + Math.max(0, (Math.max(sumL, sumR) - HUB) / 2), minTop);

  const bands: SankeyBandLayout[] = [];
  const nodes: SankeyNodeLayout[] = [];
  const pushBand = (
    key: string,
    n: SpColumnNode,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ) => {
    const t0 = n.value * PX;
    const t = Math.max(t0, MIN_BAND);
    const dy = (t0 - t) / 2;
    bands.push({
      key,
      keys: [n.key],
      d: curve(x1, y1 + dy, y1 + dy + t, x2, y2 + dy, y2 + dy + t),
      color: n.color,
      opacity: n.bandOpacity,
    });
  };
  const pushNode = (n: SpColumnNode, x: number, right: boolean) => {
    nodes.push({
      key: n.key,
      keys: [n.key],
      x,
      y: n.y,
      width: NW,
      height: n.height,
      rx: 2,
      color: n.color,
      right,
      ariaLabel: `${n.label} ${formatSankeyAmount(n.value)}（${pct(n.value)}）`,
    });
  };
  let y = HT + HUB / 2 - sumL / 2;
  let hy = HT;
  for (const n of lefts) {
    n.height = nodeHeight(n);
    n.y = y + (slot(n, false) - n.height) / 2;
    pushBand(`b${n.key}`, n, X.L + NW, n.y, X.H, hy);
    pushNode(n, X.L, false);
    y += slot(n, false) + gapL;
    hy += n.value * PX;
  }
  y = HT + HUB / 2 - sumR / 2;
  hy = HT;
  for (const n of rights) {
    n.height = nodeHeight(n);
    n.y = y + (slot(n, compact) - n.height) / 2;
    pushBand(`c${n.key}`, n, X.H + HW, hy, X.R, n.y);
    pushNode(n, X.R, true);
    y += slot(n, compact) + gapR;
    hy += n.value * PX;
  }

  const HALO = 4;
  const labels: SankeyLabelLayout[] = [];
  const text = (
    value: string,
    x: number,
    y: number,
    fontSize: number,
    fontWeight: number,
    fill: string,
    numeric: boolean,
  ): SankeyLabelText => ({
    text: value,
    x,
    y,
    anchor: "start",
    fontSize,
    fontWeight,
    fill,
    numeric,
    halo: HALO,
  });
  const column = (arr: SpColumnNode[], x: number, oneLine: boolean) => {
    let last = 20;
    for (const n of arr) {
      if (oneLine) {
        const cy = Math.max(n.y + n.height / 2, last + LHN / 2 + 3);
        last = cy + LHN / 2;
        const amount = formatSankeyAmount(n.value);
        const percent = pct(n.value);
        const tail =
          6 + estimateTextWidth(amount, FA) + 5 + estimateTextWidth(percent, FA * 0.92) + 10;
        const name = fitSankeySpLabel(n.label, FN, W - x - tail);
        const xa = x + estimateTextWidth(name, FN) + 6;
        const mute = pctBase > 0 && n.value / pctBase < 0.01;
        labels.push({
          key: n.key,
          keys: [n.key],
          texts: [
            text(name, x, cy, FN, 800, INK, false),
            text(amount, xa, cy, FA, 600, MUTED, true),
          ],
          pills: [
            sankeyPill(
              percent,
              xa + estimateTextWidth(amount, FA) + 5,
              cy,
              FA * 0.92,
              { x: 10, y: 6 },
              mute,
            ),
          ],
        });
        continue;
      }
      const names = wrapSankeySpLabel(n.label, LABEL_MAX_CHARS);
      const height = names.length * LHN + LHA;
      const center = Math.max(n.y + n.height / 2, last + height / 2 + LABEL_GAP);
      last = center + height / 2;
      const top = center - height / 2;
      labels.push({
        key: n.key,
        keys: [n.key],
        texts: [
          ...names.map((name, i) => text(name, x, top + LHN / 2 + i * LHN, FN, 800, INK, false)),
          text(
            `${formatSankeyAmount(n.value)}　${pct(n.value)}`,
            x,
            top + names.length * LHN + LHA / 2,
            FA,
            600,
            MUTED,
            true,
          ),
        ],
        pills: [],
      });
    }
    return last;
  };
  const endR = column(rights, X.R + NW + 8, compact);
  const endL = column(lefts, X.L + NW + 6, false);

  const header = (
    x: number,
    anchor: "start" | "end",
    spans: SankeyHeaderLayout["spans"],
  ): SankeyHeaderLayout => ({
    text: spans.map((span) => span.text).join(""),
    x,
    y: compact ? 13 : 12,
    fontSize: compact ? 14 : 12,
    fontWeight: 800,
    anchor,
    letterSpacing: ".1em",
    spans,
  });
  const inHeader = header(0, "start", [{ text: options.inTitle, fill: IN_TITLE_COLOR }]);
  const outHeader = compact
    ? header(X.R, "start", outTitleSpans(options.outTitle, MUTED).slice(0, 1))
    : header(W, "end", outTitleSpans(options.outTitle, MUTED));

  return {
    x: 0,
    width: W,
    height: Math.max(Math.ceil(Math.max(HT + HUB, endR, endL) + 12), minHeight),
    headers: [inHeader, outHeader],
    bands,
    nodes,
    labels,
    hub: {
      x: X.H,
      y: HT,
      width: HW,
      height: HUB,
      rx: 3,
      color: HUB_COLOR,
      title: null,
      amount: null,
    },
  };
}
