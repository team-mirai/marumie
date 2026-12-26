import { formatYen } from "@/client/lib/format-yen";
import { SANKEY_PREVIOUS_BALANCE_LABEL, type SankeyFlow } from "@/client/lib/sankey-flow";
import { formatSankeyPercentage } from "@/client/lib/sankey-percentage";

const SANKEY_WIDTH = 1200;

export const GREEN = "#2AA693";
export const RED = "#DC2626";
export const GRAY = "#6B7280";
export const HUB_COLOR = "#4F566B";
export const INK = "#0B0F0E";
export const MUTED = "#5B6470";

export interface SankeyLayoutOptions {
  inTitle: string;
  outTitle: string;
  tall?: boolean;
  inline?: boolean;
  hubScale?: number;
  narrowIn?: boolean;
  nameOnly?: boolean;
  labelScale?: number;
}

export interface SankeyBandLayout {
  key: string;
  keys: string[];
  d: string;
  color: string;
  opacity: number;
}

export interface SankeyNodeLayout {
  key: string;
  keys: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  color: string;
  right: boolean;
  ariaLabel: string;
}

export interface SankeyLabelText {
  text: string;
  x: number;
  y: number;
  anchor: "start" | "end";
  fontSize: number;
  fontWeight: number;
  fill: string;
  numeric: boolean;
  halo?: number;
}

export interface SankeyPillLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  text: string;
  textFill: string;
  fontSize: number;
}

export interface SankeyLabelLayout {
  key: string;
  keys: string[];
  texts: SankeyLabelText[];
  pills: SankeyPillLayout[];
}

export interface SankeyTextLayout {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontWeight: number;
}

export interface SankeyHeaderLayout extends SankeyTextLayout {
  anchor: "start" | "middle" | "end";
  letterSpacing: string;
  spans: { text: string; fill: string }[];
}

export interface SankeyLayout {
  x: number;
  width: number;
  height: number;
  headers: SankeyHeaderLayout[];
  bands: SankeyBandLayout[];
  nodes: SankeyNodeLayout[];
  labels: SankeyLabelLayout[];
  hub: {
    x: number;
    y: number;
    width: number;
    height: number;
    rx: number;
    color: string;
    title: SankeyTextLayout | null;
    amount: SankeyTextLayout | null;
  };
}

export const IN_TITLE_COLOR = "#0F8472";
const PILL_BG = "#F3F4F6";
const PILL_FG = "#374151";
const PILL_FG_MUTED = "#9CA3AF";
const SUB_INK = "#374151";

export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const c of text) width += (c.codePointAt(0) ?? 0) < 0x80 ? 0.6 : 1;
  return width * fontSize;
}

export function sankeyPill(
  text: string,
  x: number,
  centerY: number,
  fontSize: number,
  padding: { x: number; y: number },
  mute: boolean,
): SankeyPillLayout {
  const height = Math.round(fontSize + padding.y);
  return {
    x,
    y: centerY - height / 2,
    width: estimateTextWidth(text, fontSize) + padding.x,
    height,
    fill: PILL_BG,
    text,
    textFill: mute ? PILL_FG_MUTED : PILL_FG,
    fontSize,
  };
}

export function outTitleSpans(title: string, ink: string): { text: string; fill: string }[] {
  const k = title.indexOf("・");
  return k > 0
    ? [
        { text: title.slice(0, k), fill: RED },
        { text: title.slice(k), fill: ink },
      ]
    : [{ text: title, fill: RED }];
}

export function formatSankeyAmount(yen: number): string {
  return formatYen(yen);
}

export function wrapSankeyLabel(label: string, max: number): string[] {
  if (label.length <= max) return [label];
  const paren = label.indexOf("（");
  if (paren > 0) {
    return [
      ...wrapSankeyLabel(label.slice(0, paren), max),
      ...wrapSankeyLabel(label.slice(paren), max),
    ];
  }
  const plus = label.indexOf("+");
  if (plus > 0 && plus < label.length - 1) {
    return [
      ...wrapSankeyLabel(label.slice(0, plus + 1), max),
      ...wrapSankeyLabel(label.slice(plus + 1), max),
    ];
  }
  const no = label.lastIndexOf("の", max - 1);
  if (no > 1) return [label.slice(0, no + 1), ...wrapSankeyLabel(label.slice(no + 1), max)];
  return [label.slice(0, max), ...wrapSankeyLabel(label.slice(max), max)];
}

const SUB_SCALE = 0.7;

function wrapNameLines(label: string, max: number): { text: string; sub: boolean }[] {
  const paren = label.indexOf("（");
  if (paren <= 0) return wrapSankeyLabel(label, max).map((text) => ({ text, sub: false }));
  return [
    ...wrapSankeyLabel(label.slice(0, paren), max).map((text) => ({ text, sub: false })),
    ...wrapSankeyLabel(label.slice(paren), Math.floor(max / SUB_SCALE)).map((text) => ({
      text,
      sub: true,
    })),
  ];
}

interface ColumnNode {
  key: string;
  keys: string[];
  label: string;
  value: number;
  color: string;
  y: number;
  nh: number;
  inY: number;
  outY: number;
}

interface SubLink {
  parent: ColumnNode;
  node: ColumnNode;
  value: number;
}

function curve(x1: number, a1: number, b1: number, x2: number, a2: number, b2: number): string {
  const m = (x1 + x2) / 2;
  return `M${x1} ${a1}C${m} ${a1} ${m} ${a2} ${x2} ${a2}L${x2} ${b2}C${m} ${b2} ${m} ${b1} ${x1} ${b1}Z`;
}

function columnNode(key: string, label: string, value: number, color: string): ColumnNode {
  return { key, keys: [key], label, value, color, y: 0, nh: 0, inY: 0, outY: 0 };
}

function buildSubColumn(
  parents: { node: ColumnNode; subs?: { label: string; value: number }[] }[],
  prefix: string,
  color: string,
) {
  const nodes: ColumnNode[] = [];
  const byLabel = new Map<string, ColumnNode>();
  const links: SubLink[] = [];
  for (const { node: parent, subs } of parents) {
    for (const sub of subs ?? []) {
      let node = byLabel.get(sub.label);
      if (!node) {
        node = columnNode(`${prefix}:${sub.label}`, sub.label, 0, color);
        byLabel.set(sub.label, node);
        nodes.push(node);
      }
      node.value += sub.value;
      if (!node.keys.includes(parent.key)) node.keys.push(parent.key);
      if (!parent.keys.includes(node.key)) parent.keys.push(node.key);
      links.push({ parent, node, value: sub.value });
    }
  }
  return { nodes, links };
}

interface SankeyLock {
  hasL2: boolean;
  hasR2: boolean;
  maxH: number;
  below: number;
  minX: number;
  maxX: number;
}

const NO_LOCK: Omit<SankeyLock, "hasL2" | "hasR2"> = {
  maxH: 0,
  below: 0,
  minX: Number.POSITIVE_INFINITY,
  maxX: Number.NEGATIVE_INFINITY,
};

const hasSubs = (items: SankeyFlow["incomes"]) =>
  items.some((item) => (item.subs ?? []).length > 0);

export function layoutSankey(
  flow: SankeyFlow,
  options: SankeyLayoutOptions,
  alternatives: SankeyFlow[] = [],
): SankeyLayout {
  const all = [flow, ...alternatives];
  const base: SankeyLock = {
    ...NO_LOCK,
    hasL2: all.some((f) => hasSubs(f.incomes)),
    hasR2: all.some((f) => hasSubs(f.expenses)),
  };
  const lock = alternatives.reduce<SankeyLock>((acc, alt) => {
    const m = buildSankey(alt, options, base).metrics;
    return {
      ...acc,
      maxH: Math.max(acc.maxH, m.maxH),
      below: Math.max(acc.below, m.below),
      minX: Math.min(acc.minX, m.minX),
      maxX: Math.max(acc.maxX, m.maxX),
    };
  }, base);
  return buildSankey(flow, options, lock).layout;
}

function buildSankey(flow: SankeyFlow, options: SankeyLayoutOptions, lock: SankeyLock) {
  const { tall = false, inline = false, hubScale = 1, nameOnly = false, labelScale = 1 } = options;
  const W = SANKEY_WIDTH;
  const HEAD = 56;
  const HUB = (tall ? 620 : inline ? 340 : 440) * hubScale;
  const NW = 14.4;
  const HW = 44;
  let HX = (W - HW) / 2;
  const X = tall
    ? { L2: 228, L1: 440, R1: W - 440 - NW, R2: W - 220 - NW }
    : { L2: 212, L1: 407, R1: W - 412 - NW, R2: W - 192 - NW };
  const outTotal =
    flow.expenses.reduce((sum, item) => sum + item.value, 0) + (flow.balance?.value ?? 0);
  const scale = Math.max(flow.total, outTotal);
  const PX = scale > 0 ? HUB / scale : 0;
  const G1 = tall ? 26 : inline ? 6 : 18;
  const MINH = 6;
  const MINB = 3;
  const GO = tall ? 14 : 8;

  const pctBase = flow.total > 0 ? flow.total : outTotal;
  const pct = (v: number) => formatSankeyPercentage(v, pctBase) || "0%";

  const L1 = flow.incomes.map((item, i) =>
    columnNode(
      `i${i}`,
      item.label,
      item.value,
      item.label === SANKEY_PREVIOUS_BALANCE_LABEL ? GRAY : GREEN,
    ),
  );
  const left = buildSubColumn(
    L1.map((node, i) => ({ node, subs: flow.incomes[i].subs })),
    "l",
    GREEN,
  );
  const R1 = flow.expenses.map((item, i) => columnNode(`o${i}`, item.label, item.value, RED));
  const right = buildSubColumn(
    R1.map((node, i) => ({ node, subs: flow.expenses[i].subs })),
    "r",
    RED,
  );
  if (flow.balance) R1.push(columnNode("cash", flow.balance.label, flow.balance.value, GRAY));
  const L2 = left.nodes;
  const R2 = right.nodes;

  const noL2 = L2.length === 0 && !lock.hasL2;
  const noR2 = R2.length === 0 && !lock.hasR2;
  if (noL2) {
    X.L1 = 220;
    HX = 470;
    X.R1 = 720;
    X.R2 = W - 220 - NW;
  }
  if (noL2 && noR2) {
    X.L1 = 320;
    HX = (W - HW) / 2;
    X.R1 = W - 320 - NW;
    X.L2 = X.L1 - 200;
    X.R2 = X.R1 + 200;
  }
  const narrowIn = !!options.narrowIn && noL2 && noR2;
  if (narrowIn) {
    const shift = Math.round((HX - X.L1 - NW) * 0.2);
    HX -= shift;
    X.R1 -= shift;
    X.R2 -= shift;
  }

  const NMF = (tall ? 23 : 19) * labelScale;
  const NLH = (tall ? 28 : 23) * labelScale;
  const AMF = tall ? 16 : 13;
  const ALH = nameOnly ? 0 : tall ? 21 : 18;
  const PLH = NLH * 0.78;
  const linesHeight = (lines: { sub: boolean }[]) =>
    lines.reduce((sum, line) => sum + (line.sub ? PLH : NLH), 0);
  const isOneLine = (lineCount: number, single: boolean) =>
    inline && !nameOnly && lineCount === 1 && !single;
  const labelHeight = (node: ColumnNode, max: number, single: boolean) => {
    const lines = wrapNameLines(node.label, max);
    return isOneLine(lines.length, single) ? NLH : linesHeight(lines) + ALH;
  };
  const nodeHeight = (node: ColumnNode) => Math.max(node.value * PX, MINH);
  const slot = (node: ColumnNode, max: number, single: boolean) =>
    Math.max(nodeHeight(node), labelHeight(node, max, single));
  const columnHeight = (arr: ColumnNode[], gap: number, max: number, single = false) =>
    arr.reduce((sum, node) => sum + slot(node, max, single), 0) + gap * Math.max(arr.length - 1, 0);
  const maxL1 = noL2 ? 10 : 7;
  const maxR1 = noR2 ? 10 : 7;
  const singleL1 = noL2 && L1.length === 1;
  const GOL = tall ? GO : GO + 4;
  const hL1 = columnHeight(L1, G1, maxL1, singleL1);
  const hL2 = columnHeight(L2, GOL, 10);
  const hR1 = columnHeight(R1, G1, maxR1);
  const hR2 = columnHeight(R2, GO, 10);
  const MAXH = Math.max(HUB, hL1, hL2, hR1, hR2, lock.maxH);
  const C = HEAD + MAXH / 2;
  const TOP = C - HUB / 2;
  const place = (arr: ColumnNode[], gap: number, height: number, max: number, single = false) => {
    let y = C - height / 2;
    for (const node of arr) {
      const s = slot(node, max, single);
      node.nh = nodeHeight(node);
      node.y = y + (s - node.nh) / 2;
      node.inY = node.y;
      node.outY = node.y;
      y += s + gap;
    }
  };
  place(L1, G1, hL1, maxL1, singleL1);
  place(L2, GOL, hL2, 10);
  place(R1, G1, hR1, maxR1);
  place(R2, GO, hR2, 10);

  const bands: SankeyBandLayout[] = [];
  const band = (
    key: string,
    keys: string[],
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    v: number,
    color: string,
    opacity: number,
  ) => {
    const t0 = v * PX;
    const t = Math.max(t0, MINB);
    const dy = (t0 - t) / 2;
    bands.push({
      key,
      keys,
      d: curve(x1, y1 + dy, y1 + dy + t, x2, y2 + dy, y2 + dy + t),
      color,
      opacity,
    });
  };
  left.links.forEach(({ parent, node, value }, i) => {
    band(
      `a${i}`,
      [node.key, parent.key],
      X.L2 + NW,
      node.outY,
      X.L1,
      parent.inY,
      value,
      GREEN,
      0.14,
    );
    node.outY += value * PX;
    parent.inY += value * PX;
  });
  let hy = TOP;
  for (const node of L1) {
    band(`b${node.key}`, node.keys, X.L1 + NW, node.outY, HX, hy, node.value, node.color, 0.2);
    node.outY += node.value * PX;
    hy += node.value * PX;
  }
  hy = TOP;
  for (const node of R1) {
    const isBalance = node.color === GRAY;
    band(
      `c${node.key}`,
      node.keys,
      HX + HW,
      hy,
      X.R1,
      node.inY,
      node.value,
      node.color,
      isBalance ? 0.2 : 0.16,
    );
    hy += node.value * PX;
    node.inY += node.value * PX;
  }
  right.links.forEach(({ parent, node, value }, i) => {
    band(`d${i}`, [node.key, parent.key], X.R1 + NW, parent.outY, X.R2, node.inY, value, RED, 0.12);
    parent.outY += value * PX;
    node.inY += value * PX;
  });

  const nodes: SankeyNodeLayout[] = [];
  const pushNodes = (arr: ColumnNode[], x: number, isRight: boolean) => {
    for (const node of arr) {
      nodes.push({
        key: node.key,
        keys: node.keys,
        x,
        y: node.y,
        width: NW,
        height: node.nh,
        rx: 3,
        color: node.color,
        right: isRight,
        ariaLabel: `${node.label} ${formatSankeyAmount(node.value)}（${pct(node.value)}）`,
      });
    }
  };
  pushNodes(L2, X.L2, false);
  pushNodes(L1, X.L1, false);
  pushNodes(R1, X.R1, true);
  pushNodes(R2, X.R2, true);

  const HALO = 5;
  const labels: SankeyLabelLayout[] = [];
  let maxY = HEAD + MAXH;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  const extend = (x: number, anchor: "start" | "end", width: number) => {
    minX = Math.min(minX, anchor === "end" ? x - width : x);
    maxX = Math.max(maxX, anchor === "end" ? x : x + width);
  };
  const column = (
    arr: ColumnNode[],
    x: number,
    anchor: "start" | "end",
    halo: number | undefined,
    max: number,
    size: "normal" | "small" | "large" = "normal",
    single = false,
  ) => {
    const wide = narrowIn && arr === R1;
    const nameSize = (size === "small" ? (NMF * 17) / 19 : NMF) * (wide ? 0.92 : 1);
    const amountSize = (size === "large" ? (AMF * 14) / 13 : AMF) * (wide ? 1.08 : 1);
    const oneLineHeight = NLH * (wide ? 0.96 : 1);
    const pillSize = amountSize * 0.92;
    let prev = Number.NEGATIVE_INFINITY;
    for (const node of arr) {
      const lines = wrapNameLines(node.label, max);
      const amount = formatSankeyAmount(node.value);
      const percent = pct(node.value);
      const mute = pctBase > 0 && node.value / pctBase < 0.01;
      const amountWidth = estimateTextWidth(amount, amountSize) + 6;
      const pillWidth = estimateTextWidth(percent, pillSize) + 12;
      const rowWidth = nameOnly ? 0 : amountWidth + pillWidth;
      const oneLine = isOneLine(lines.length, single);
      const namesHeight = linesHeight(lines);
      const H = oneLine ? oneLineHeight : namesHeight + ALH;
      const top = Math.max(node.y + node.nh / 2 - H / 2, prev + (oneLine ? 2 : 6));
      prev = top + H;
      maxY = Math.max(maxY, prev);
      const nameWidth = (line: { text: string; sub: boolean }) =>
        estimateTextWidth(line.text, line.sub ? nameSize * SUB_SCALE : nameSize);
      const texts: SankeyLabelText[] = [];
      const amountRow = (xa: number, yc: number) => {
        texts.push({
          text: amount,
          x: xa,
          y: yc,
          anchor: "start",
          fontSize: amountSize,
          fontWeight: 600,
          fill: MUTED,
          numeric: true,
          halo,
        });
        return [sankeyPill(percent, xa + amountWidth, yc, pillSize, { x: 12, y: 7 }, mute)];
      };
      if (oneLine) {
        const width = nameWidth(lines[0]);
        const total = width + 12 + rowWidth;
        const x0 = anchor === "end" ? x - total : x;
        const yc = top + oneLineHeight / 2;
        extend(x, anchor, total);
        texts.push({
          text: lines[0].text,
          x: x0,
          y: yc,
          anchor: "start",
          fontSize: nameSize,
          fontWeight: 800,
          fill: INK,
          numeric: false,
          halo,
        });
        labels.push({
          key: node.key,
          keys: node.keys,
          texts,
          pills: amountRow(x0 + width + 12, yc),
        });
        continue;
      }
      extend(x, anchor, Math.max(rowWidth, ...lines.map(nameWidth)));
      let y = top;
      for (const line of lines) {
        const lh = line.sub ? PLH : NLH;
        texts.push({
          text: line.text,
          x,
          y: y + lh / 2,
          anchor,
          fontSize: line.sub ? nameSize * SUB_SCALE : nameSize,
          fontWeight: line.sub ? 700 : 800,
          fill: line.sub ? SUB_INK : INK,
          numeric: false,
          halo,
        });
        y += lh;
      }
      const pills = nameOnly
        ? []
        : amountRow(anchor === "end" ? x - rowWidth : x, top + namesHeight + ALH / 2 + 1);
      labels.push({ key: node.key, keys: node.keys, texts, pills });
    }
  };
  if (tall) column(L2, X.L2 - 14, "end", undefined, 10, "small");
  else column(L2, X.L2 - 20, "end", undefined, 10, "large");
  if (noL2) column(L1, X.L1 - 14, "end", undefined, 10, "normal", singleL1);
  else column(L1, X.L1 - 10, "end", HALO, 7);
  if (noR2) column(R1, X.R1 + NW + 14, "start", undefined, 10);
  else column(R1, X.R1 + NW + 10, "start", HALO, 7);
  column(R2, X.R2 + NW + 14, "start", undefined, 10, "small");

  const height = Math.max(Math.ceil(Math.max(maxY, TOP + HUB) + 32), Math.ceil(C + lock.below));
  const headerSize = tall ? 27 : 19;
  const header = (x: number, text: string, spans: SankeyHeaderLayout["spans"]) => ({
    text,
    x,
    y: headerSize + 2,
    fontSize: headerSize,
    fontWeight: 800,
    anchor: "middle" as const,
    letterSpacing: ".08em",
    spans,
  });
  const headers = [
    header((X.L2 + X.L1 + NW) / 2, options.inTitle, [
      { text: options.inTitle, fill: IN_TITLE_COLOR },
    ]),
    header((X.R1 + X.R2 + NW) / 2, options.outTitle, outTitleSpans(options.outTitle, INK)),
  ];
  for (const h of headers) {
    const half = (estimateTextWidth(h.text, h.fontSize) * 1.08) / 2;
    extend(h.x - half, "start", half * 2);
  }
  const vx = Math.min(
    Number.isFinite(minX) ? Math.max(0, Math.floor(minX - 16)) : 0,
    Number.isFinite(lock.minX) ? lock.minX : W,
  );
  const vr = Math.max(
    Number.isFinite(maxX) ? Math.min(W, Math.ceil(maxX + 16)) : W,
    Number.isFinite(lock.maxX) ? lock.maxX : 0,
  );
  const totalSize = tall ? 24 : 18;

  const layout: SankeyLayout = {
    x: vx,
    width: vr - vx,
    height,
    headers,
    bands,
    nodes,
    labels,
    hub: {
      x: HX,
      y: TOP,
      width: HW,
      height: HUB,
      rx: 6,
      color: HUB_COLOR,
      title: {
        text: "合計",
        x: HX + HW / 2,
        y: TOP - (totalSize + 18),
        fontSize: tall ? 22 : 17,
        fontWeight: 800,
      },
      amount: {
        text: formatSankeyAmount(flow.total),
        x: HX + HW / 2,
        y: TOP - 12,
        fontSize: totalSize,
        fontWeight: 700,
      },
    },
  };
  return {
    layout,
    metrics: { maxH: MAXH, below: height - C, minX: vx, maxX: vr },
  };
}
