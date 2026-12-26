export function toggleOpen(open: readonly string[], slug: string): string[] {
  return open.includes(slug) ? open.filter((item) => item !== slug) : [...open, slug];
}

export function anchoredSheetMarginTop(
  marginTop: number,
  cardHeight: number,
  targetCardHeight: number,
): number {
  return marginTop + cardHeight - targetCardHeight;
}

export function collapsedSheetMarginBottom(marginTop: number, minHeight: number): number {
  return -(marginTop + minHeight);
}
