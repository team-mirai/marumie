import { CategoryAggregation } from "@/server/contexts/public-finance/domain/models/category-aggregation";
import type {
  SankeyData,
  SankeyLink,
  SankeyNode,
} from "@/server/contexts/shared/domain/models/sankey-data";

export class SankeyDataBuilder {
  build(rawAggregation: CategoryAggregation): SankeyData {
    const aggregation = CategoryAggregation.dropNonPositiveItems(rawAggregation);

    const nodes: SankeyNode[] = [];
    const links: SankeyLink[] = [];
    const nodeIds = new Set<string>();

    const incomeByCategory = new Map<string, number>();

    for (const item of aggregation.income) {
      if (item.subcategory) {
        const nodeId = createSafariCompatibleId(`income-sub-${item.subcategory}`);
        if (!nodeIds.has(nodeId)) {
          nodes.push({
            id: nodeId,
            label: item.subcategory,
            nodeType: "income-sub",
          });
          nodeIds.add(nodeId);
        }
      }

      const current = incomeByCategory.get(item.category) || 0;
      incomeByCategory.set(item.category, current + item.totalAmount);
    }

    for (const category of incomeByCategory.keys()) {
      const nodeId = createSafariCompatibleId(`income-${category}`);
      if (!nodeIds.has(nodeId)) {
        nodes.push({
          id: nodeId,
          label: category,
          nodeType: "income",
        });
        nodeIds.add(nodeId);
      }
    }

    nodes.push({
      id: createSafariCompatibleId("合計"),
      label: "合計",
      nodeType: "total",
    });

    const expenseByCategory = new Map<string, number>();

    for (const item of aggregation.expense) {
      const current = expenseByCategory.get(item.category) || 0;
      expenseByCategory.set(item.category, current + item.totalAmount);
    }

    const totalIncome = Array.from(incomeByCategory.values()).reduce(
      (sum, amount) => sum + amount,
      0,
    );
    const totalExpense = Array.from(expenseByCategory.values()).reduce(
      (sum, amount) => sum + amount,
      0,
    );

    const expenseItems = [...aggregation.expense];

    if (totalIncome > totalExpense) {
      const currentBalance = totalIncome - totalExpense;
      expenseByCategory.set("(仕訳中)", currentBalance);

      expenseItems.push({
        category: "(仕訳中)",
        totalAmount: currentBalance,
      });
    }

    for (const category of expenseByCategory.keys()) {
      const nodeId = createSafariCompatibleId(`expense-${category}`);
      if (!nodeIds.has(nodeId)) {
        nodes.push({
          id: nodeId,
          label: category,
          nodeType: "expense",
        });
        nodeIds.add(nodeId);
      }
    }

    for (const item of expenseItems) {
      if (item.subcategory) {
        const nodeId = createSafariCompatibleId(`expense-sub-${item.subcategory}`);
        if (!nodeIds.has(nodeId)) {
          nodes.push({
            id: nodeId,
            label: item.subcategory,
            nodeType: "expense-sub",
          });
          nodeIds.add(nodeId);
        }
      }
    }

    for (const item of aggregation.income) {
      if (item.subcategory) {
        links.push({
          source: createSafariCompatibleId(`income-sub-${item.subcategory}`),
          target: createSafariCompatibleId(`income-${item.category}`),
          value: item.totalAmount,
        });
      }
    }

    for (const [category, amount] of incomeByCategory) {
      links.push({
        source: createSafariCompatibleId(`income-${category}`),
        target: createSafariCompatibleId("合計"),
        value: amount,
      });
    }

    for (const [category, amount] of expenseByCategory) {
      links.push({
        source: createSafariCompatibleId("合計"),
        target: createSafariCompatibleId(`expense-${category}`),
        value: amount,
      });
    }

    for (const item of expenseItems) {
      if (item.subcategory) {
        links.push({
          source: createSafariCompatibleId(`expense-${item.category}`),
          target: createSafariCompatibleId(`expense-sub-${item.subcategory}`),
          value: item.totalAmount,
        });
      }
    }

    return { nodes, links };
  }
}

function generateHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    // why: JS の数値は倍精度なので、ビット演算で 32bit 整数に丸めて桁あふれを防ぐ
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

function createSafariCompatibleId(originalId: string): string {
  return originalId.replace(/[^a-zA-Z0-9\-_]/g, (match) => {
    return `_${generateHash(match)}`;
  });
}
