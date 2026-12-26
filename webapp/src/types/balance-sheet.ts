export interface BalanceSheetData {
  left: {
    currentAssets: number;
    fixedAssets: number;
    debtExcess: number;
  };
  right: {
    currentLiabilities: number;
    fixedLiabilities: number;
    netAssets: number;
  };
}

export const BALANCE_SHEET_LABELS = {
  currentAssets: "流動資産",
  fixedAssets: "固定資産",
  debtExcess: "債務超過",
  currentLiabilities: "流動負債",
  fixedLiabilities: "固定負債",
  netAssets: "純資産",
} as const;
