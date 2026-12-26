export function canSetGrantExpenditureFlag(transactionType: "income" | "expense"): boolean {
  return transactionType === "expense";
}

export interface GrantExpenditureFlagValidationResult {
  isValid: boolean;
  errorMessage?: string;
}

export function validateGrantExpenditureFlagUpdate(
  transactionType: "income" | "expense",
): GrantExpenditureFlagValidationResult {
  if (!canSetGrantExpenditureFlag(transactionType)) {
    return {
      isValid: false,
      errorMessage: "交付金フラグは支出取引のみに設定できます",
    };
  }
  return { isValid: true };
}
