export const MAX_JOURNAL_AMOUNT = 999_999_999_999;

export function isJournalAmount(amount: number): boolean {
  return Number.isSafeInteger(amount) && amount > 0 && amount <= MAX_JOURNAL_AMOUNT;
}

export const INVALID_JOURNAL_AMOUNT_MESSAGE = `金額は1円以上${MAX_JOURNAL_AMOUNT}円以下の整数で指定してください`;
