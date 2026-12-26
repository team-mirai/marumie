import "server-only";
import { Prisma, type PrismaClient, type ResearchFundPayee } from "@prisma/client";
import {
  PayeeError,
  type Payee,
  type PayeeDeletionResult,
  type PayeeInput,
  type PayeeJournalEntry,
} from "@/server/contexts/research-fund/domain/models/payee";
import type { PayeeAlias } from "@/server/contexts/research-fund/domain/models/payee-alias";
import {
  payeeMergeAddedAliases,
  payeeMergeRejection,
  type PayeeMergeCandidate,
  type PayeeMergeResult,
} from "@/server/contexts/research-fund/domain/models/payee-merge";
import type { PayeeRepository } from "@/server/contexts/research-fund/domain/repositories/payee-repository.interface";
import { entryAmountOf } from "@/shared/research-fund/journal-line";

function model(row: ResearchFundPayee): Payee {
  return {
    id: String(row.id),
    politicianId: String(row.politicianId),
    name: row.name,
    postalCode: row.postalCode,
    address: row.address,
    invoiceRegistrationNumber: row.invoiceRegistrationNumber,
  };
}
async function unique<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      throw new PayeeError("同じ名称・住所の支払先がすでに登録されています");
    throw error;
  }
}
class PublishedEntriesFound extends Error {
  constructor(readonly publishedCount: number) {
    super("published entries found");
  }
}
export class PrismaPayeeRepository implements PayeeRepository {
  constructor(private prisma: PrismaClient) {}
  async list(politicianId: string, bookId: string) {
    const rows = await this.prisma.researchFundPayee.findMany({
      where: { politicianId: BigInt(politicianId) },
      include: { _count: { select: { journalEntries: { where: { bookId: BigInt(bookId) } } } } },
      orderBy: [{ name: "asc" }, { address: "asc" }],
    });
    return rows.map((row) => ({ ...model(row), usageCount: row._count.journalEntries }));
  }
  async listJournalEntries(politicianId: string, id: string, bookId: string) {
    const rows = await this.prisma.researchFundJournalEntry.findMany({
      where: {
        bookId: BigInt(bookId),
        payeeId: BigInt(id),
        payee: { politicianId: BigInt(politicianId) },
      },
      include: { lines: { select: { side: true, amount: true } } },
      orderBy: [{ entryDate: "desc" }, { id: "asc" }],
    });
    return rows.map(
      (row): PayeeJournalEntry => ({
        id: String(row.id),
        entryDate: row.entryDate.toISOString().slice(0, 10),
        description: row.description,
        amount: entryAmountOf(row.lines),
        status: row.status,
      }),
    );
  }
  async find(politicianId: string, id: string) {
    const row = await this.prisma.researchFundPayee.findFirst({
      where: { id: BigInt(id), politicianId: BigInt(politicianId) },
    });
    return row ? model(row) : null;
  }
  async create(politicianId: string, input: PayeeInput) {
    return model(
      await unique(() =>
        this.prisma.researchFundPayee.create({
          data: { ...input, politicianId: BigInt(politicianId) },
        }),
      ),
    );
  }
  async update(politicianId: string, id: string, input: PayeeInput) {
    return unique(() =>
      this.prisma.$transaction(async (tx) => {
        const result = await tx.researchFundPayee.updateMany({
          where: { id: BigInt(id), politicianId: BigInt(politicianId) },
          data: input,
        });
        if (result.count !== 1) throw new PayeeError("支払先が見つかりません");
        return model(await tx.researchFundPayee.findUniqueOrThrow({ where: { id: BigInt(id) } }));
      }),
    );
  }
  async listAliases(politicianId: string, id: string): Promise<PayeeAlias[]> {
    const rows = await this.prisma.researchFundPayeeAlias.findMany({
      where: { payeeId: BigInt(id), payee: { politicianId: BigInt(politicianId) } },
      include: { document: { select: { id: true, originalFilename: true } } },
      orderBy: { id: "asc" },
    });
    if (rows.length === 0) return [];
    const shared = await this.prisma.researchFundPayeeAlias.findMany({
      where: {
        normalizedName: { in: rows.map((row) => row.normalizedName) },
        payeeId: { not: BigInt(id) },
        payee: { politicianId: BigInt(politicianId) },
      },
      include: { payee: { select: { id: true, name: true } } },
      orderBy: [{ payeeId: "asc" }],
    });
    return rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      source: row.source,
      document: row.document
        ? { id: String(row.document.id), originalFilename: row.document.originalFilename }
        : null,
      createdAt: row.createdAt.toISOString(),
      sharedWith: shared
        .filter((other) => other.normalizedName === row.normalizedName)
        .map((other) => ({ id: String(other.payee.id), name: other.payee.name })),
    }));
  }
  async deleteAlias(politicianId: string, id: string, aliasId: string) {
    const result = await this.prisma.researchFundPayeeAlias.deleteMany({
      where: {
        id: BigInt(aliasId),
        payeeId: BigInt(id),
        payee: { politicianId: BigInt(politicianId) },
      },
    });
    return result.count === 1;
  }
  async deletionImpact(politicianId: string, id: string) {
    if (!(await this.find(politicianId, id))) return null;
    const [publishedCount, unlinkedCount] = await Promise.all([
      this.prisma.researchFundJournalEntry.count({
        where: { payeeId: BigInt(id), status: "published" },
      }),
      this.prisma.researchFundJournalEntry.count({
        where: { payeeId: BigInt(id), status: { not: "published" } },
      }),
    ]);
    return { publishedCount, unlinkedCount };
  }
  // why: PostgreSQL の更新は、並行して公開された仕訳の条件を評価し直して対象から外す。先に紐づけを外してから残りを数えれば、公開中の仕訳を見落とさない
  async delete(politicianId: string, id: string): Promise<PayeeDeletionResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const payee = await tx.researchFundPayee.findFirst({
          where: { id: BigInt(id), politicianId: BigInt(politicianId) },
          select: { id: true },
        });
        if (!payee) return { status: "not-found" as const };
        const unlinked = await tx.researchFundJournalEntry.updateMany({
          where: { payeeId: payee.id, status: { not: "published" } },
          data: {
            payeeId: null,
            payeeLinkSource: null,
            payeeLinkConfidence: null,
            payeeLinkReason: null,
          },
        });
        const publishedCount = await tx.researchFundJournalEntry.count({
          where: { payeeId: payee.id, status: "published" },
        });
        if (publishedCount > 0) throw new PublishedEntriesFound(publishedCount);
        await tx.researchFundPayee.delete({ where: { id: payee.id } });
        return { status: "deleted" as const, unlinkedCount: unlinked.count };
      });
    } catch (error) {
      if (error instanceof PublishedEntriesFound)
        return { status: "published", publishedCount: error.publishedCount };
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")
        throw new PayeeError(
          "削除中に仕訳が紐づけられたため削除できませんでした。もう一度お試しください",
        );
      throw error;
    }
  }
  async listMergeCandidates(politicianId: string, id: string): Promise<PayeeMergeCandidate[]> {
    const rows = await this.prisma.researchFundPayee.findMany({
      where: { politicianId: BigInt(politicianId), id: { not: BigInt(id) } },
      include: {
        _count: { select: { journalEntries: true } },
        aliases: { select: { name: true, normalizedName: true }, orderBy: { id: "asc" } },
      },
      orderBy: [{ name: "asc" }, { address: "asc" }],
    });
    return rows.map((row) => ({
      ...model(row),
      entryCount: row._count.journalEntries,
      aliases: row.aliases,
    }));
  }
  async merge(politicianId: string, targetId: string, sourceId: string): Promise<PayeeMergeResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const [target, source] = await Promise.all(
          [targetId, sourceId].map((id) =>
            tx.researchFundPayee.findFirst({
              where: { id: BigInt(id), politicianId: BigInt(politicianId) },
              include: {
                aliases: {
                  select: { id: true, name: true, normalizedName: true, documentId: true },
                  orderBy: { id: "asc" },
                },
              },
            }),
          ),
        );
        if (!target || !source) return { status: "not-found" as const };
        const rejection = payeeMergeRejection(model(target), model(source));
        if (rejection) return { status: "rejected" as const, reason: rejection };
        const moved = await tx.researchFundJournalEntry.updateMany({
          where: { payeeId: source.id },
          data: { payeeId: target.id },
        });
        const added = payeeMergeAddedAliases(source, target.aliases);
        const moving = source.aliases.filter((alias) => added.includes(alias));
        for (const alias of source.aliases) {
          if (moving.includes(alias) || alias.documentId === null) continue;
          const existing = target.aliases.find(
            (other) => other.normalizedName === alias.normalizedName,
          );
          if (existing && existing.documentId === null)
            await tx.researchFundPayeeAlias.updateMany({
              where: { id: existing.id, documentId: null },
              data: { documentId: alias.documentId },
            });
        }
        if (moving.length > 0)
          await tx.researchFundPayeeAlias.updateMany({
            where: { id: { in: moving.map((alias) => alias.id) } },
            data: { payeeId: target.id },
          });
        const recorded = added.filter((alias) => !moving.some((other) => other === alias));
        if (recorded.length > 0)
          await tx.researchFundPayeeAlias.createMany({
            data: recorded.map(({ name, normalizedName }) => ({
              payeeId: target.id,
              name,
              normalizedName,
              source: "manual" as const,
            })),
          });
        await tx.researchFundPayee.delete({ where: { id: source.id } });
        return { status: "merged" as const, movedEntryCount: moved.count };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2003" || error.code === "P2002")
      )
        throw new PayeeError(
          "統合中に支払先の紐づけ・表記が変わったため統合できませんでした。もう一度お試しください",
        );
      throw error;
    }
  }
}
