export function resolveIncomeAmount(debitAmount: number, creditAmount: number): number {
  if (Number.isFinite(creditAmount) && creditAmount > 0) {
    return creditAmount;
  }
  return Number.isFinite(debitAmount) ? debitAmount : 0;
}

export function resolveExpenseAmount(debitAmount: number, creditAmount: number): number {
  if (Number.isFinite(debitAmount) && debitAmount > 0) {
    return debitAmount;
  }
  return Number.isFinite(creditAmount) ? creditAmount : 0;
}

export function sanitizeText(value: string | null | undefined, maxLength?: number): string {
  if (!value) {
    return "";
  }

  const normalized = value.replace(/\s+/g, " ").trim();
  if (maxLength && normalized.length > maxLength) {
    return normalized.slice(0, maxLength);
  }

  return normalized;
}

// why: 様式その6 は、1 件 10 万円以上の収入を個別に記載し、未満を合算して記載する
export const TEN_MAN_THRESHOLD = 100_000;

export function isAboveThreshold(amount: number, threshold: number = TEN_MAN_THRESHOLD): boolean {
  return amount >= threshold;
}

export function buildBikou(
  transactionNo: string,
  memo: string | null | undefined,
  memoMaxLength: number = 160,
  totalMaxLength: number = 200,
): string {
  const mfRowInfo = `MF行番号: ${transactionNo || "-"}`;
  const memoText = sanitizeText(memo, memoMaxLength);
  const combined = memoText ? `${memoText} / ${mfRowInfo}` : mfRowInfo;

  return sanitizeText(combined, totalMaxLength) || mfRowInfo;
}
