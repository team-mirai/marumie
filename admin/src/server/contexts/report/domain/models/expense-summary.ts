import { isGrantExpenditureRow } from "@/server/contexts/report/domain/models/expense-transaction";
import type { ExpenseData } from "@/server/contexts/report/domain/models/report-data";

export interface ExpenseSummaryItem {
  amount: number | null;
  grantAmount: number | null;
  bikou: string | null;
}

export interface RegularExpenseSummary {
  personnelExpense: ExpenseSummaryItem;
  utilityExpense: ExpenseSummaryItem;
  suppliesExpense: ExpenseSummaryItem;
  officeExpense: ExpenseSummaryItem;
  subtotal: ExpenseSummaryItem;
}

export interface PoliticalActivityExpenseSummary {
  organizationExpense: ExpenseSummaryItem;
  electionExpense: ExpenseSummaryItem;
  businessExpense: ExpenseSummaryItem;
  publicationExpense: ExpenseSummaryItem;
  advertisingExpense: ExpenseSummaryItem;
  partyExpense: ExpenseSummaryItem;
  otherBusinessExpense: ExpenseSummaryItem;
  researchExpense: ExpenseSummaryItem;
  donationGrantExpense: ExpenseSummaryItem;
  otherPoliticalExpense: ExpenseSummaryItem;
  subtotal: ExpenseSummaryItem;
}

export interface ExpenseSummaryData {
  regularExpenses: RegularExpenseSummary;
  politicalActivityExpenses: PoliticalActivityExpenseSummary;
  totalAmount: number;
}

const createSummaryItem = (
  amount: number | null,
  grantAmount: number | null = null,
): ExpenseSummaryItem => ({
  amount,
  grantAmount,
  bikou: null,
});

const calculateRegularExpenseGrantAmount = (section: {
  rows: Array<{ kingaku: number; koufukin?: number }>;
}): number => {
  return section.rows.filter(isGrantExpenditureRow).reduce((sum, row) => sum + row.kingaku, 0);
};

const calculatePoliticalExpenseGrantAmount = (
  sections: Array<{ rows: Array<{ kingaku: number; koufukin?: number }> }>,
): number => {
  return sections.reduce((total, section) => {
    const sectionGrant = section.rows
      .filter(isGrantExpenditureRow)
      .reduce((sum, row) => sum + row.kingaku, 0);
    return total + sectionGrant;
  }, 0);
};

const toGrantAmountOrNull = (amount: number): number | null => {
  return amount > 0 ? amount : null;
};

export const ExpenseSummaryData = {
  fromExpenseData(expenseData: ExpenseData): ExpenseSummaryData {
    const personnelAmount = expenseData.personnelExpenses.totalAmount;
    const utilityAmount = expenseData.utilityExpenses.totalAmount;
    const suppliesAmount = expenseData.suppliesExpenses.totalAmount;
    const officeAmount = expenseData.officeExpenses.totalAmount;

    const personnelGrantAmount = 0;
    const utilityGrantAmount = calculateRegularExpenseGrantAmount(expenseData.utilityExpenses);
    const suppliesGrantAmount = calculateRegularExpenseGrantAmount(expenseData.suppliesExpenses);
    const officeGrantAmount = calculateRegularExpenseGrantAmount(expenseData.officeExpenses);

    const regularSubtotal = personnelAmount + utilityAmount + suppliesAmount + officeAmount;
    const regularGrantSubtotal =
      personnelGrantAmount + utilityGrantAmount + suppliesGrantAmount + officeGrantAmount;

    const organizationAmount = expenseData.organizationExpenses.reduce(
      (sum, s) => sum + s.totalAmount,
      0,
    );
    const electionAmount = expenseData.electionExpenses.reduce((sum, s) => sum + s.totalAmount, 0);
    const publicationAmount = expenseData.publicationExpenses.reduce(
      (sum, s) => sum + s.totalAmount,
      0,
    );
    const advertisingAmount = expenseData.advertisingExpenses.reduce(
      (sum, s) => sum + s.totalAmount,
      0,
    );
    const partyAmount = expenseData.fundraisingPartyExpenses.reduce(
      (sum, s) => sum + s.totalAmount,
      0,
    );
    const otherBusinessAmount = expenseData.otherBusinessExpenses.reduce(
      (sum, s) => sum + s.totalAmount,
      0,
    );
    const researchAmount = expenseData.researchExpenses.reduce((sum, s) => sum + s.totalAmount, 0);
    const donationGrantAmount = expenseData.donationGrantExpenses.reduce(
      (sum, s) => sum + s.totalAmount,
      0,
    );
    const otherPoliticalAmount = expenseData.otherPoliticalExpenses.reduce(
      (sum, s) => sum + s.totalAmount,
      0,
    );

    const organizationGrantAmount = calculatePoliticalExpenseGrantAmount(
      expenseData.organizationExpenses,
    );
    const electionGrantAmount = calculatePoliticalExpenseGrantAmount(expenseData.electionExpenses);
    const publicationGrantAmount = calculatePoliticalExpenseGrantAmount(
      expenseData.publicationExpenses,
    );
    const advertisingGrantAmount = calculatePoliticalExpenseGrantAmount(
      expenseData.advertisingExpenses,
    );
    const partyGrantAmount = calculatePoliticalExpenseGrantAmount(
      expenseData.fundraisingPartyExpenses,
    );
    const otherBusinessGrantAmount = calculatePoliticalExpenseGrantAmount(
      expenseData.otherBusinessExpenses,
    );
    const researchGrantAmount = calculatePoliticalExpenseGrantAmount(expenseData.researchExpenses);
    const donationGrantGrantAmount = calculatePoliticalExpenseGrantAmount(
      expenseData.donationGrantExpenses,
    );
    const otherPoliticalGrantAmount = calculatePoliticalExpenseGrantAmount(
      expenseData.otherPoliticalExpenses,
    );

    const businessAmount =
      publicationAmount + advertisingAmount + partyAmount + otherBusinessAmount;
    const businessGrantAmount =
      publicationGrantAmount + advertisingGrantAmount + partyGrantAmount + otherBusinessGrantAmount;

    const politicalSubtotal =
      organizationAmount +
      electionAmount +
      businessAmount +
      researchAmount +
      donationGrantAmount +
      otherPoliticalAmount;
    const politicalGrantSubtotal =
      organizationGrantAmount +
      electionGrantAmount +
      businessGrantAmount +
      researchGrantAmount +
      donationGrantGrantAmount +
      otherPoliticalGrantAmount;

    const totalAmount = regularSubtotal + politicalSubtotal;

    return {
      regularExpenses: {
        personnelExpense: createSummaryItem(
          personnelAmount > 0 ? personnelAmount : null,
          toGrantAmountOrNull(personnelGrantAmount),
        ),
        utilityExpense: createSummaryItem(
          utilityAmount > 0 ? utilityAmount : null,
          toGrantAmountOrNull(utilityGrantAmount),
        ),
        suppliesExpense: createSummaryItem(
          suppliesAmount > 0 ? suppliesAmount : null,
          toGrantAmountOrNull(suppliesGrantAmount),
        ),
        officeExpense: createSummaryItem(
          officeAmount > 0 ? officeAmount : null,
          toGrantAmountOrNull(officeGrantAmount),
        ),
        subtotal: createSummaryItem(regularSubtotal, toGrantAmountOrNull(regularGrantSubtotal)),
      },
      politicalActivityExpenses: {
        organizationExpense: createSummaryItem(
          organizationAmount,
          toGrantAmountOrNull(organizationGrantAmount),
        ),
        electionExpense: createSummaryItem(
          electionAmount,
          toGrantAmountOrNull(electionGrantAmount),
        ),
        businessExpense: createSummaryItem(
          businessAmount,
          toGrantAmountOrNull(businessGrantAmount),
        ),
        publicationExpense: createSummaryItem(
          publicationAmount,
          toGrantAmountOrNull(publicationGrantAmount),
        ),
        advertisingExpense: createSummaryItem(
          advertisingAmount,
          toGrantAmountOrNull(advertisingGrantAmount),
        ),
        partyExpense: createSummaryItem(partyAmount, toGrantAmountOrNull(partyGrantAmount)),
        otherBusinessExpense: createSummaryItem(
          otherBusinessAmount,
          toGrantAmountOrNull(otherBusinessGrantAmount),
        ),
        researchExpense: createSummaryItem(
          researchAmount,
          toGrantAmountOrNull(researchGrantAmount),
        ),
        donationGrantExpense: createSummaryItem(
          donationGrantAmount,
          toGrantAmountOrNull(donationGrantGrantAmount),
        ),
        otherPoliticalExpense: createSummaryItem(
          otherPoliticalAmount,
          toGrantAmountOrNull(otherPoliticalGrantAmount),
        ),
        subtotal: createSummaryItem(politicalSubtotal, toGrantAmountOrNull(politicalGrantSubtotal)),
      },
      totalAmount,
    };
  },

  shouldOutputSheet(data: ExpenseSummaryData): boolean {
    return data.totalAmount > 0;
  },
} as const;
