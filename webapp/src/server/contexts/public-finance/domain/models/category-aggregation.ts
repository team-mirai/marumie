export interface CategoryAggregationItem {
  category: string;
  subcategory?: string;
  totalAmount: number;
}

export interface CategoryAggregation {
  income: CategoryAggregationItem[];
  expense: CategoryAggregationItem[];
}

export interface BalanceInfo {
  previousYearBalance: number;
  currentYearBalance: number;
  liabilityBalance: number;
}

export const DEFAULT_SUBCATEGORY_MAX_COUNT = 8;

export const CategoryAggregation = {
  dropNonPositiveItems(data: CategoryAggregation): CategoryAggregation {
    return {
      income: data.income.filter((item) => item.totalAmount > 0),
      expense: data.expense.filter((item) => item.totalAmount > 0),
    };
  },

  renameOtherCategories(data: CategoryAggregation): CategoryAggregation {
    const income = data.income.map((item) => ({
      ...item,
      category: item.category === "その他" ? "その他の収入" : item.category,
    }));

    const expense = data.expense.map((item) => ({
      ...item,
      category: item.category === "その他" ? "その他の支出" : item.category,
    }));

    return { income, expense };
  },

  consolidateSmallItems(
    data: CategoryAggregation,
    options: { targetMaxCount: number },
  ): CategoryAggregation {
    const incomeThreshold = calculateDynamicThreshold(data.income, options.targetMaxCount);
    const expenseThreshold = calculateDynamicThreshold(data.expense, options.targetMaxCount);

    const consolidatedIncome = consolidateSmallItemsByType(data.income, incomeThreshold);
    const consolidatedExpense = consolidateSmallItemsByType(data.expense, expenseThreshold);

    return {
      income: consolidatedIncome,
      expense: consolidatedExpense,
    };
  },

  adjustWithBalance(
    data: CategoryAggregation,
    balance: BalanceInfo,
    options: { isFriendlyCategory: boolean },
  ): CategoryAggregation {
    const result = {
      income: [...data.income],
      expense: [...data.expense],
    };

    if (balance.previousYearBalance > 0) {
      result.income.push({
        category: "昨年からの現金残高",
        totalAmount: balance.previousYearBalance,
      });
    }

    if (balance.currentYearBalance > 0 && !options.isFriendlyCategory) {
      result.expense.push({
        category: "現金残高",
        totalAmount: balance.currentYearBalance,
      });
    }

    if (balance.currentYearBalance > 0 && options.isFriendlyCategory) {
      const unpaidAmount = Math.max(balance.liabilityBalance, 0);
      const actualCashBalance = Math.max(balance.currentYearBalance, 0);
      const balanceAmount = Math.max(0, actualCashBalance - unpaidAmount);

      if (unpaidAmount > 0) {
        result.expense.push({
          category: "現金残高",
          subcategory: "未払費用",
          totalAmount: unpaidAmount,
        });
      }

      if (balanceAmount > 0) {
        result.expense.push({
          category: "現金残高",
          subcategory: "収支",
          totalAmount: balanceAmount,
        });
      }
    }

    return result;
  },
};

function calculateDynamicThreshold(
  items: Array<{ subcategory?: string; totalAmount: number }>,
  targetCount: number,
): number {
  const subcategoryItems = items.filter((item) => item.subcategory);

  if (subcategoryItems.length <= targetCount) {
    return 0;
  }

  const sortedItems = [...subcategoryItems].sort((a, b) => b.totalAmount - a.totalAmount);

  const totalAmount = items.reduce((sum, item) => sum + item.totalAmount, 0);
  const onePercentThreshold = totalAmount * 0.01;

  const dynamicThreshold = sortedItems[targetCount - 1].totalAmount;

  return Math.max(dynamicThreshold, onePercentThreshold);
}

function consolidateSmallItemsByType(
  items: CategoryAggregationItem[],
  threshold: number,
): CategoryAggregationItem[] {
  const smallItems = items.filter((item) => item.subcategory && item.totalAmount < threshold);
  const largeItems = items.filter((item) => !item.subcategory || item.totalAmount >= threshold);

  const smallItemsByCategory = new Map<string, CategoryAggregationItem[]>();
  for (const item of smallItems) {
    const categoryItems = smallItemsByCategory.get(item.category) || [];
    smallItemsByCategory.set(item.category, [...categoryItems, item]);
  }

  const consolidatedSmallItems = Array.from(smallItemsByCategory).map(([category, categoryItems]) =>
    consolidateCategoryItems(category, categoryItems),
  );

  return [...largeItems, ...consolidatedSmallItems];
}

function consolidateCategoryItems(
  category: string,
  categoryItems: CategoryAggregationItem[],
): CategoryAggregationItem {
  if (categoryItems.length === 1) {
    return categoryItems[0];
  }

  const totalAmount = categoryItems.reduce((sum, item) => sum + item.totalAmount, 0);
  return {
    ...categoryItems[0],
    subcategory: `その他（${category}）`,
    totalAmount,
  };
}
