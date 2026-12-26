export interface IBalanceSheetRepository {
  getCashBalance(organizationIds: string[], asOfFinancialYear: number): Promise<number>;

  getReceivables(organizationIds: string[], asOfFinancialYear: number): Promise<number>;

  getBorrowingIncome(organizationIds: string[], asOfFinancialYear: number): Promise<number>;

  getBorrowingExpense(organizationIds: string[], asOfFinancialYear: number): Promise<number>;

  getCurrentLiabilities(organizationIds: string[], financialYear: number): Promise<number>;

  getCurrentLiabilitiesBalance(
    organizationIds: string[],
    asOfFinancialYear: number,
  ): Promise<number>;
}
