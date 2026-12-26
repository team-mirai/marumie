import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import {
  ExpenditureGroupError,
  type ExpenditureGroupRecord,
  type ExpenditureGroupWrite,
  type LinkableEntry,
} from "@/server/contexts/research-fund/domain/models/expenditure-group";
import type { ExpenditureGroupRepository } from "@/server/contexts/research-fund/domain/repositories/expenditure-group-repository.interface";
import { EXPENSE_LINE, expenseAmountOf, expenseLinesOf } from "@/shared/research-fund/journal-line";

const include = {
  outcomes: { orderBy: { displayOrder: "asc" as const } },
  items: { orderBy: { entryId: "asc" as const } },
} satisfies Prisma.ResearchFundExpenditureGroupInclude;
type Row = Prisma.ResearchFundExpenditureGroupGetPayload<{ include: typeof include }>;

const expenseWhere = {
  source: { in: ["manual", "scan"] },
  lines: { some: EXPENSE_LINE },
} satisfies Prisma.ResearchFundJournalEntryWhereInput;

function model(row: Row): ExpenditureGroupRecord {
  return {
    id: String(row.id),
    title: row.title,
    description: row.description,
    outcomes: row.outcomes.map((outcome) => ({ label: outcome.label, url: outcome.url })),
    entryIds: row.items.map((item) => String(item.entryId)),
  };
}

// why: READ COMMITTED では、読んだ後に別のトランザクションが追加・削除しても気づけず、表示順の採番と並べ替えの検証が古い値のまま通る
const serializableOptions = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
};

async function serializable<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002")
        throw new ExpenditureGroupError("他の支出群に紐づいている仕訳は選べません");
      if (error.code === "P2034")
        throw new ExpenditureGroupError("他の操作と競合しました。もう一度保存してください");
    }
    throw error;
  }
}

interface EntryRow {
  id: bigint;
  entryDate: Date;
  description: string;
  status: string;
  lines: readonly { side: string; amount: Prisma.Decimal; account: { type: string } }[];
  groupItems: readonly { groupId: bigint }[];
}

function linkableEntry(row: EntryRow): LinkableEntry | null {
  if (expenseLinesOf(row.lines).length === 0) return null;
  return {
    id: String(row.id),
    entryDate: row.entryDate.toISOString().slice(0, 10),
    description: row.description,
    amount: expenseAmountOf(row.lines),
    groupId: row.groupItems[0] ? String(row.groupItems[0].groupId) : null,
    published: row.status === "published",
  };
}

export class PrismaExpenditureGroupRepository implements ExpenditureGroupRepository {
  constructor(private prisma: PrismaClient) {}

  async book(bookId: string) {
    const row = await this.prisma.researchFundBook.findUnique({
      where: { id: BigInt(bookId) },
      select: { policyComment: true },
    });
    return row ? { policyComment: row.policyComment ?? "" } : null;
  }

  async savePolicyComment(bookId: string, policyComment: string) {
    const result = await this.prisma.researchFundBook.updateMany({
      where: { id: BigInt(bookId) },
      data: { policyComment: policyComment || null },
    });
    if (result.count !== 1) throw new ExpenditureGroupError("帳簿が見つかりません");
  }

  async list(bookId: string) {
    const rows = await this.prisma.researchFundExpenditureGroup.findMany({
      where: { bookId: BigInt(bookId) },
      include,
      orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
    });
    return rows.map(model);
  }

  async find(bookId: string, groupId: string) {
    const row = await this.prisma.researchFundExpenditureGroup.findFirst({
      where: { id: BigInt(groupId), bookId: BigInt(bookId) },
      include,
    });
    return row ? model(row) : null;
  }

  async entries(bookId: string) {
    const rows = await this.prisma.researchFundJournalEntry.findMany({
      where: { bookId: BigInt(bookId), ...expenseWhere },
      include: {
        lines: { include: { account: true } },
        groupItems: { select: { groupId: true } },
      },
      orderBy: [{ entryDate: "asc" }, { id: "asc" }],
    });
    return rows.flatMap((row) => {
      const linkable = linkableEntry(row);
      return linkable ? [linkable] : [];
    });
  }

  async candidates(bookId: string) {
    const rows = await this.prisma.researchFundJournalEntry.findMany({
      where: { bookId: BigInt(bookId), ...expenseWhere },
      include: {
        lines: { include: { account: true } },
        groupItems: { select: { groupId: true, group: { select: { title: true } } } },
        payee: { select: { name: true } },
      },
      orderBy: [{ entryDate: "asc" }, { id: "asc" }],
    });
    return rows.flatMap((row) => {
      const linkable = linkableEntry(row);
      if (!linkable) return [];
      const accountLabels = expenseLinesOf(row.lines).map((line) => line.account.label);
      return [
        {
          ...linkable,
          groupTitle: row.groupItems[0]?.group.title ?? null,
          payeeName: row.payee?.name ?? null,
          accountLabel: [...new Set(accountLabels)].join("・"),
          note: row.note ?? "",
          memo: row.memo ?? "",
          documentId: row.documentId === null ? null : String(row.documentId),
        },
      ];
    });
  }

  async create(bookId: string, input: ExpenditureGroupWrite) {
    return serializable(() =>
      this.prisma.$transaction(async (tx) => {
        const displayOrder = await tx.researchFundExpenditureGroup.count({
          where: { bookId: BigInt(bookId) },
        });
        const row = await tx.researchFundExpenditureGroup.create({
          data: {
            bookId: BigInt(bookId),
            title: input.title,
            description: input.description,
            displayOrder,
          },
        });
        await this.replaceLinks(tx, bookId, row.id, input);
        return String(row.id);
      }, serializableOptions),
    );
  }

  async update(bookId: string, groupId: string, input: ExpenditureGroupWrite) {
    await serializable(() =>
      this.prisma.$transaction(async (tx) => {
        const result = await tx.researchFundExpenditureGroup.updateMany({
          where: { id: BigInt(groupId), bookId: BigInt(bookId) },
          data: { title: input.title, description: input.description },
        });
        if (result.count !== 1) throw new ExpenditureGroupError("支出群が見つかりません");
        await tx.researchFundGroupItem.deleteMany({ where: { groupId: BigInt(groupId) } });
        await tx.researchFundGroupOutcome.deleteMany({ where: { groupId: BigInt(groupId) } });
        await this.replaceLinks(tx, bookId, BigInt(groupId), input);
      }, serializableOptions),
    );
  }

  async remove(bookId: string, groupId: string) {
    const result = await this.prisma.researchFundExpenditureGroup.deleteMany({
      where: { id: BigInt(groupId), bookId: BigInt(bookId) },
    });
    if (result.count !== 1) throw new ExpenditureGroupError("支出群が見つかりません");
  }

  async reorder(bookId: string, groupIds: readonly string[]) {
    await serializable(() =>
      this.prisma.$transaction(async (tx) => {
        const rows = await tx.researchFundExpenditureGroup.findMany({
          where: { bookId: BigInt(bookId) },
          select: { id: true },
        });
        const current = new Set(rows.map((row) => String(row.id)));
        if (current.size !== groupIds.length || groupIds.some((groupId) => !current.has(groupId)))
          throw new ExpenditureGroupError(
            "一覧が更新されています。再読み込みしてから並べ替えてください",
          );
        for (const [displayOrder, groupId] of groupIds.entries())
          await tx.researchFundExpenditureGroup.update({
            where: { id: BigInt(groupId) },
            data: { displayOrder },
          });
      }, serializableOptions),
    );
  }

  private async replaceLinks(
    tx: Prisma.TransactionClient,
    bookId: string,
    groupId: bigint,
    input: ExpenditureGroupWrite,
  ) {
    if (input.entryIds.length > 0) {
      const ids = input.entryIds.map((entryId) => BigInt(entryId));
      const belonging = await tx.researchFundJournalEntry.count({
        where: { id: { in: ids }, bookId: BigInt(bookId), ...expenseWhere },
      });
      if (belonging !== ids.length)
        throw new ExpenditureGroupError("この帳簿にない仕訳は紐づけられません");
      const taken = await tx.researchFundGroupItem.count({
        where: { entryId: { in: ids }, groupId: { not: groupId } },
      });
      if (taken > 0) throw new ExpenditureGroupError("他の支出群に紐づいている仕訳は選べません");
      await tx.researchFundGroupItem.createMany({
        data: ids.map((entryId) => ({ groupId, entryId })),
      });
    }
    if (input.outcomes.length > 0)
      await tx.researchFundGroupOutcome.createMany({
        data: input.outcomes.map((outcome, displayOrder) => ({
          groupId,
          label: outcome.label,
          url: outcome.url,
          displayOrder,
        })),
      });
  }
}
