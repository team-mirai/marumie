import type { BalanceSheetData } from "@/types/balance-sheet";

export interface BalanceSheet {
  cashBalance: number;
  receivables: number;
  borrowingIncome: number;
  borrowingExpense: number;
  currentLiabilities: number;
}

export const BalanceSheet = {
  fromInput(input: BalanceSheet): BalanceSheetData {
    const currentAssets = BalanceSheet.calculateCurrentAssets(input.cashBalance, input.receivables);
    const fixedAssets = 0;
    const fixedLiabilities = BalanceSheet.calculateFixedLiabilities(
      input.borrowingIncome,
      input.borrowingExpense,
    );

    const [netAssets, debtExcess] = BalanceSheet.calculateNetAssetsAndDebtExcess(
      currentAssets,
      fixedAssets,
      input.currentLiabilities,
      fixedLiabilities,
    );

    return {
      left: {
        currentAssets,
        fixedAssets,
        debtExcess,
      },
      right: {
        currentLiabilities: input.currentLiabilities,
        fixedLiabilities,
        netAssets,
      },
    };
  },

  calculateCurrentAssets(cashBalance: number, receivables: number): number {
    return cashBalance + receivables;
  },

  calculateFixedLiabilities(borrowingIncome: number, borrowingExpense: number): number {
    return borrowingIncome - borrowingExpense;
  },

  calculateNetAssetsAndDebtExcess(
    currentAssets: number,
    fixedAssets: number,
    currentLiabilities: number,
    fixedLiabilities: number,
  ): [netAssets: number, debtExcess: number] {
    const totalAssets = currentAssets + fixedAssets;
    const totalLiabilities = currentLiabilities + fixedLiabilities;
    const balance = totalAssets - totalLiabilities;

    if (balance >= 0) {
      return [balance, 0];
    }
    return [0, Math.abs(balance)];
  },
};
