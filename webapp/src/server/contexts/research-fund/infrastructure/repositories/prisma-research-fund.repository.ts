import "server-only";
import type { Prisma, PrismaClient, ResearchFundMaskingStatus } from "@prisma/client";
import {
  MASKED_RECEIPT_MIME,
  type PublishedAccount,
  type PublishedExpenditureGroup,
  type PublishedExpense,
  type PublishedPoliticianProfile,
  type PublishedPoliticianResearchFund,
  type PublishedResearchFund,
  type PublishedResearchFundPageRef,
} from "@/server/contexts/research-fund/domain/models/published-research-fund";
import type {
  ResearchFundComingSoonPolitician,
  ResearchFundPoliticianSource,
} from "@/server/contexts/research-fund/domain/models/research-fund-politician-list";
import {
  COMING_SOON_POLITICIAN_CONDITION,
  PUBLIC_RESEARCH_FUND_POLITICIAN_CONDITION,
  PUBLISHED_JOURNAL_ENTRY_CONDITION,
} from "@/server/contexts/research-fund/domain/models/research-fund-publication";
import type { ResearchFundRepository } from "@/server/contexts/research-fund/domain/repositories/research-fund-repository.interface";
import type { ResearchFundRow } from "@/shared/research-fund/aggregation";
import {
  buildLegalCategoryCatalog,
  type LegalCategoryCatalog,
  legalCategoryOverrideOf,
  type ResearchFundLegalCategory,
} from "@/shared/research-fund/legal-category";
import { expenseLinesOf, researchFundRowsOf } from "@/shared/research-fund/journal-line";

const entrySelect = {
  id: true,
  entryDate: true,
  description: true,
  note: true,
  splitGroup: true,
  documentId: true,
  legalCategoryOverride: { select: { legalCategoryKey: true } },
  document: { select: { maskingStatus: true, maskedKey: true } },
  lines: {
    select: {
      id: true,
      side: true,
      accountKey: true,
      amount: true,
      account: {
        select: { type: true, label: true, legalLabel: true, legalCategoryKey: true },
      },
    },
    orderBy: { id: "asc" as const },
  },
} satisfies Prisma.ResearchFundJournalEntrySelect;

const summaryEntrySelect = {
  entryDate: true,
  legalCategoryOverride: { select: { legalCategoryKey: true } },
  lines: {
    select: {
      side: true,
      accountKey: true,
      amount: true,
      account: {
        select: { type: true, label: true, legalLabel: true, legalCategoryKey: true },
      },
    },
  },
} satisfies Prisma.ResearchFundJournalEntrySelect;

type SummaryLine = Prisma.ResearchFundJournalEntryGetPayload<{
  select: typeof summaryEntrySelect;
}>["lines"][number];

type OverridableEntry = { legalCategoryOverride?: { legalCategoryKey: string } | null };

function overrideOf(
  entry: OverridableEntry,
  catalog: LegalCategoryCatalog,
): ResearchFundLegalCategory | null {
  return legalCategoryOverrideOf(entry.legalCategoryOverride?.legalCategoryKey, catalog);
}

const politicianProfileSelect = {
  name: true,
  slug: true,
  nameKana: true,
  house: true,
  constituency: true,
  profileUrl: true,
  websiteUrl: true,
  snsUrls: true,
  photoPath: true,
} satisfies Prisma.PoliticianSelect;

function profileOf(
  politician: Prisma.PoliticianGetPayload<{ select: typeof politicianProfileSelect }>,
): PublishedPoliticianProfile {
  return {
    name: politician.name,
    slug: politician.slug,
    nameKana: politician.nameKana,
    house: politician.house,
    constituency: politician.constituency,
    profileUrl: politician.profileUrl,
    websiteUrl: politician.websiteUrl,
    snsUrls: politician.snsUrls,
    hasPhoto: politician.photoPath !== null,
  };
}

function dateOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export class PrismaResearchFundRepository implements ResearchFundRepository {
  constructor(private prisma: PrismaClient) {}

  async findPublished(slug: string, financialYear: number): Promise<PublishedResearchFund | null> {
    const book = await this.prisma.researchFundBook.findFirst({
      where: { financialYear, politician: { slug } },
      select: {
        financialYear: true,
        publishedThrough: true,
        asOfDate: true,
        nextUpdateNote: true,
        policyComment: true,
        details: true,
        politician: {
          select: {
            ...politicianProfileSelect,
            isResearchFundPublic: true,
            books: {
              where: { journalEntries: { some: PUBLISHED_JOURNAL_ENTRY_CONDITION } },
              select: { financialYear: true },
              orderBy: { financialYear: "asc" },
            },
          },
        },
        journalEntries: {
          where: PUBLISHED_JOURNAL_ENTRY_CONDITION,
          select: entrySelect,
          orderBy: [{ entryDate: "desc" }, { id: "asc" }],
        },
        expenditureGroups: {
          orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
          select: {
            id: true,
            title: true,
            description: true,
            outcomes: {
              orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
              select: { label: true, url: true },
            },
            items: {
              where: { entry: PUBLISHED_JOURNAL_ENTRY_CONDITION },
              select: { entry: { select: entrySelect } },
            },
          },
        },
      },
    });
    if (!book) return null;

    const rows: ResearchFundRow[] = [];
    const expenses: PublishedExpense[] = [];
    const accounts: Record<string, PublishedAccount> = {};
    const catalog = await this.legalCategoryCatalog(book.journalEntries);

    for (const entry of book.journalEntries) {
      const date = dateOf(entry.entryDate);
      const override = overrideOf(entry, catalog);
      for (const { line, row } of researchFundRowsOf({
        date,
        lines: entry.lines,
        legalCategoryOverride: override,
      })) {
        rows.push(row);
        if (row.type === "grant") {
          expenses.push({
            kind: "grant",
            id: String(line.id),
            entryId: String(entry.id),
            date,
            accountKey: row.accountKey,
            description: entry.description,
            amount: row.amount,
            note: entry.note,
            splitGroup: null,
            ...receiptOf(entry.document),
          });
          continue;
        }
        accounts[line.accountKey] = accountOf(line);
        expenses.push({
          kind: "expense",
          id: String(line.id),
          entryId: String(entry.id),
          date,
          accountKey: row.accountKey,
          description: entry.description,
          amount: row.amount,
          note: entry.note,
          splitGroup: entry.splitGroup,
          ...receiptOf(entry.document),
          ...(override ? { legalCategoryOverride: override } : {}),
        });
      }
    }

    const groups: PublishedExpenditureGroup[] = book.expenditureGroups
      .filter((group) => group.items.length > 0)
      .map((group) => ({
        id: String(group.id),
        title: group.title,
        description: group.description,
        outcomes: group.outcomes.map((outcome) => ({ label: outcome.label, url: outcome.url })),
        entries: group.items.flatMap(({ entry }) =>
          expenseLinesOf(entry.lines).map((line) => {
            accounts[line.accountKey] = accountOf(line);
            return {
              entryId: String(entry.id),
              entryDate: dateOf(entry.entryDate),
              amount: line.amount.toNumber(),
              accountKey: line.accountKey,
            };
          }),
        ),
      }));

    return {
      politician: profileOf(book.politician),
      publishedYears: book.politician.books.map((politicianBook) => politicianBook.financialYear),
      isPublic: book.politician.isResearchFundPublic,
      financialYear: book.financialYear,
      asOfDate: book.asOfDate ? dateOf(book.asOfDate) : null,
      nextUpdateNote: book.nextUpdateNote,
      policyComment: book.policyComment,
      details: book.details,
      publishedThrough: book.publishedThrough ? dateOf(book.publishedThrough) : null,
      rows,
      accounts,
      expenses,
      groups,
    };
  }

  async findPublishedForHome(financialYear: number): Promise<PublishedPoliticianResearchFund[]> {
    const politicians = await this.prisma.politician.findMany({
      where: {
        ...PUBLIC_RESEARCH_FUND_POLITICIAN_CONDITION,
        books: {
          some: { financialYear, journalEntries: { some: PUBLISHED_JOURNAL_ENTRY_CONDITION } },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
      select: {
        name: true,
        slug: true,
        nameKana: true,
        house: true,
        photoPath: true,
        books: {
          where: { financialYear },
          select: {
            asOfDate: true,
            publishedThrough: true,
            journalEntries: {
              where: PUBLISHED_JOURNAL_ENTRY_CONDITION,
              select: summaryEntrySelect,
              orderBy: [{ entryDate: "asc" }, { id: "asc" }],
            },
          },
        },
      },
    });
    const catalog = await this.legalCategoryCatalog(
      politicians.flatMap((politician) => politician.books[0]?.journalEntries ?? []),
    );

    return politicians.map((politician): PublishedPoliticianResearchFund => {
      const book = politician.books[0];
      const rows: ResearchFundRow[] = [];
      const accounts: Record<string, PublishedAccount> = {};
      let expenseCount = 0;

      for (const entry of book?.journalEntries ?? []) {
        for (const { line, row } of researchFundRowsOf({
          date: dateOf(entry.entryDate),
          lines: entry.lines,
          legalCategoryOverride: overrideOf(entry, catalog),
        })) {
          rows.push(row);
          if (row.type !== "expense") continue;
          accounts[line.accountKey] = accountOf(line);
          expenseCount += 1;
        }
      }

      return {
        politician: {
          name: politician.name,
          slug: politician.slug,
          nameKana: politician.nameKana,
          house: politician.house,
          hasPhoto: politician.photoPath !== null,
        },
        asOfDate: book?.asOfDate ? dateOf(book.asOfDate) : null,
        publishedThrough: book?.publishedThrough ? dateOf(book.publishedThrough) : null,
        rows,
        accounts,
        expenseCount,
      };
    });
  }

  private async legalCategoryCatalog(
    entries: readonly OverridableEntry[],
  ): Promise<LegalCategoryCatalog> {
    if (!entries.some((entry) => entry.legalCategoryOverride)) return new Map();
    return buildLegalCategoryCatalog(
      await this.prisma.researchFundAccount.findMany({
        where: { legalCategoryKey: { not: null } },
        select: { legalCategoryKey: true, legalLabel: true },
      }),
    );
  }

  async findPoliticians(financialYear: number): Promise<ResearchFundPoliticianSource[]> {
    const politicians = await this.prisma.politician.findMany({
      where: { ...PUBLIC_RESEARCH_FUND_POLITICIAN_CONDITION, books: { some: { financialYear } } },
      orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
      select: {
        name: true,
        slug: true,
        nameKana: true,
        house: true,
        constituency: true,
        photoPath: true,
        books: {
          where: { financialYear },
          select: {
            publishedThrough: true,
            journalEntries: {
              where: PUBLISHED_JOURNAL_ENTRY_CONDITION,
              select: { entryDate: true },
              orderBy: { entryDate: "asc" },
            },
          },
        },
      },
    });

    return politicians.map((politician) => {
      const book = politician.books[0];
      return {
        slug: politician.slug,
        name: politician.name,
        nameKana: politician.nameKana,
        house: politician.house,
        constituency: politician.constituency,
        hasPhoto: politician.photoPath !== null,
        publishedMonths: (book?.journalEntries ?? []).map((entry) =>
          dateOf(entry.entryDate).slice(0, 7),
        ),
        publishedThrough: book?.publishedThrough ? dateOf(book.publishedThrough).slice(0, 7) : null,
      };
    });
  }

  async findComingSoonPoliticians(): Promise<ResearchFundComingSoonPolitician[]> {
    const politicians = await this.prisma.politician.findMany({
      where: COMING_SOON_POLITICIAN_CONDITION,
      orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
      select: {
        slug: true,
        name: true,
        nameKana: true,
        photoPath: true,
        researchFundComingSoonNote: true,
      },
    });
    return politicians.map((politician) => ({
      slug: politician.slug,
      name: politician.name,
      nameKana: politician.nameKana,
      hasPhoto: politician.photoPath !== null,
      note: politician.researchFundComingSoonNote?.trim() || null,
    }));
  }

  async findComingSoonProfile(
    slug: string,
  ): Promise<{ politician: PublishedPoliticianProfile; note: string | null } | null> {
    const politician = await this.prisma.politician.findFirst({
      where: { slug, ...COMING_SOON_POLITICIAN_CONDITION },
      select: { ...politicianProfileSelect, researchFundComingSoonNote: true },
    });
    if (!politician) return null;
    return {
      politician: profileOf(politician),
      note: politician.researchFundComingSoonNote?.trim() || null,
    };
  }

  async findPublishedPageRefs(): Promise<PublishedResearchFundPageRef[]> {
    const books = await this.prisma.researchFundBook.findMany({
      where: {
        politician: PUBLIC_RESEARCH_FUND_POLITICIAN_CONDITION,
        journalEntries: { some: PUBLISHED_JOURNAL_ENTRY_CONDITION },
      },
      select: { financialYear: true, politician: { select: { slug: true } } },
      orderBy: [{ politicianId: "asc" }, { financialYear: "asc" }],
    });

    return books.map((book) => ({
      slug: book.politician.slug,
      financialYear: book.financialYear,
    }));
  }

  async findPublishedReceipt(entryId: string) {
    const entry = await this.prisma.researchFundJournalEntry.findFirst({
      where: { id: BigInt(entryId), ...PUBLISHED_JOURNAL_ENTRY_CONDITION },
      select: { document: { select: { maskingStatus: true, maskedKey: true } } },
    });
    const maskedKey = maskedKeyOf(entry?.document ?? null);
    return maskedKey ? { maskedKey } : null;
  }
}

function maskedKeyOf(
  document: { maskingStatus: ResearchFundMaskingStatus; maskedKey: string | null } | null,
): string | null {
  return document?.maskingStatus === "succeeded" ? document.maskedKey : null;
}

function receiptOf(
  document: { maskingStatus: ResearchFundMaskingStatus; maskedKey: string | null } | null,
): Pick<PublishedExpense, "hasReceipt" | "receiptReady" | "receiptMime"> {
  const ready = maskedKeyOf(document) !== null;
  return {
    hasReceipt: document !== null,
    receiptReady: ready,
    receiptMime: ready ? MASKED_RECEIPT_MIME : null,
  };
}

function accountOf(line: SummaryLine): PublishedAccount {
  return {
    label: line.account.label,
    legalLabel: line.account.legalLabel || line.account.label,
    legalCategoryKey: line.account.legalCategoryKey ?? "",
  };
}
