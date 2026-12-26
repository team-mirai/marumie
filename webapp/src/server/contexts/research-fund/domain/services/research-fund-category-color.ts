const LEGAL_CATEGORY_COLORS: Record<string, string> = {
  personnel: "#0369A1",
  utilities: "#126C81",
  "equipment-supplies": "#4D7C0F",
  office: "#047857",
  exchange: "#C2410C",
  publicity: "#A16207",
  research: "#047857",
  donation: "#BE185D",
  stay: "#0369A1",
  "other-expenses": "#334155",
};

const FALLBACK_COLOR = "#334155";

export function researchFundCategoryColor(legalCategoryKey: string): string {
  return LEGAL_CATEGORY_COLORS[legalCategoryKey] ?? FALLBACK_COLOR;
}
