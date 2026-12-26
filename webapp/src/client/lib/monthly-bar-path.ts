const BAR_RADIUS = 8;
const MAX_BAR_WIDTH = 30;
export const BAR_GAP = 2;
const MIN_BAR_HEIGHT = 3;

export function monthlyBarWidth(step: number): number {
  return Math.min(MAX_BAR_WIDTH, step * 0.42);
}

export function monthlyBarHeight(amount: number, pixelsPerYen: number): number {
  return Math.max(amount * pixelsPerYen - BAR_GAP, MIN_BAR_HEIGHT);
}

export function barUpPath(x: number, top: number, width: number, height: number): string {
  const r = Math.min(BAR_RADIUS, width / 2, height);
  const bottom = top + height;
  return `M${x} ${bottom}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + width - r}Q${x + width} ${top} ${x + width} ${top + r}V${bottom}Z`;
}

export function barDownPath(x: number, top: number, width: number, height: number): string {
  const r = Math.min(BAR_RADIUS, width / 2, height);
  const bottom = top + height;
  return `M${x} ${top}V${bottom - r}Q${x} ${bottom} ${x + r} ${bottom}H${x + width - r}Q${x + width} ${bottom} ${x + width} ${bottom - r}V${top}Z`;
}
