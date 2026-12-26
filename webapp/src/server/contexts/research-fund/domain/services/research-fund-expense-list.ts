import type {
  PublishedAccount,
  PublishedExpense,
} from "@/server/contexts/research-fund/domain/models/published-research-fund";
import type {
  ResearchFundCategoryView,
  ResearchFundExpenseView,
} from "@/server/contexts/research-fund/domain/models/research-fund-page";
import { researchFundCategoryColor } from "@/server/contexts/research-fund/domain/services/research-fund-category-color";
import { researchFundCategoryDescription } from "@/server/contexts/research-fund/domain/services/research-fund-category-description";
import { receiptKindOf } from "@/server/contexts/research-fund/domain/services/research-fund-receipt-kind";
import { resolveLegalCategoryKey, resolveLegalLabel } from "@/shared/research-fund/legal-category";

const UNKNOWN_CATEGORY_LABEL = "その他";

const GRANT_CATEGORY: ResearchFundCategoryView = { label: "支給（入金）", color: "#238778" };

function normalizeNote(note: string | null): string | null {
  return note?.trim() ? note : null;
}

export function buildExpenseViews(
  expenses: readonly PublishedExpense[],
  accounts: Readonly<Record<string, PublishedAccount>>,
  groupIdByEntryId: ReadonlyMap<string, string> = new Map(),
): ResearchFundExpenseView[] {
  return [...expenses]
    .sort(
      (a, b) =>
        compare(b.date, a.date) ||
        compare(a.splitGroup ?? "", b.splitGroup ?? "") ||
        compareIds(a.id, b.id),
    )
    .map((expense) => {
      if (expense.kind === "grant") {
        return {
          kind: expense.kind,
          id: expense.id,
          entryId: expense.entryId,
          date: expense.date,
          month: expense.date.slice(0, 7),
          description: expense.description,
          amount: expense.amount,
          accountKey: expense.accountKey,
          accountLegalLabel: GRANT_CATEGORY.label,
          detailed: GRANT_CATEGORY,
          legal: GRANT_CATEGORY,
          note: normalizeNote(expense.note),
          splitGroup: null,
          groupId: null,
          hasReceipt: expense.hasReceipt,
          receiptReady: expense.receiptReady,
          receiptKind: expense.receiptReady ? receiptKindOf(expense.receiptMime) : null,
        };
      }
      const account = accounts[expense.accountKey];
      const color = researchFundCategoryColor(account?.legalCategoryKey ?? "");
      const override = expense.legalCategoryOverride;
      const legalColor = researchFundCategoryColor(
        resolveLegalCategoryKey(account?.legalCategoryKey ?? null, override) ?? "",
      );
      const legalLabel = resolveLegalLabel(account?.legalLabel ?? null, override);
      const description = researchFundCategoryDescription(expense.accountKey);
      return {
        kind: expense.kind,
        id: expense.id,
        entryId: expense.entryId,
        date: expense.date,
        month: expense.date.slice(0, 7),
        description: expense.description,
        amount: expense.amount,
        accountKey: expense.accountKey,
        accountLegalLabel: account?.legalLabel || UNKNOWN_CATEGORY_LABEL,
        detailed: {
          label: account?.label || UNKNOWN_CATEGORY_LABEL,
          color,
          ...(description && { description }),
        },
        legal: { label: legalLabel || UNKNOWN_CATEGORY_LABEL, color: legalColor },
        note: normalizeNote(expense.note),
        splitGroup: expense.splitGroup,
        groupId: groupIdByEntryId.get(expense.entryId) ?? null,
        hasReceipt: expense.hasReceipt,
        receiptReady: expense.receiptReady,
        receiptKind: expense.receiptReady ? receiptKindOf(expense.receiptMime) : null,
      };
    });
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareIds(a: string, b: string): number {
  const diff = Number(a) - Number(b);
  return Number.isFinite(diff) ? diff : compare(a, b);
}
