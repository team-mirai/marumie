import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import {
  GrantRegistrationError,
  type GrantWrite,
} from "@/server/contexts/research-fund/domain/models/grant-registration";
import type { GrantRepository } from "@/server/contexts/research-fund/domain/repositories/grant-repository.interface";
import { GRANT_LINE, grantAmountOf } from "@/shared/research-fund/journal-line";

function monthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { gte: start, lt: end };
}

export class PrismaGrantRepository implements GrantRepository {
  constructor(private prisma: PrismaClient) {}

  async book(bookId: string) {
    const row = await this.prisma.researchFundBook.findUnique({
      where: { id: BigInt(bookId) },
      select: { financialYear: true, politician: { select: { termStart: true } } },
    });
    return row
      ? {
          financialYear: row.financialYear,
          termStart: row.politician.termStart.toISOString().slice(0, 10),
        }
      : null;
  }

  async registeredGrants(bookId: string) {
    const rows = await this.prisma.researchFundJournalEntry.findMany({
      where: { bookId: BigInt(bookId), source: "grant" },
      select: {
        entryDate: true,
        lines: { where: GRANT_LINE, select: { side: true, accountKey: true, amount: true } },
      },
    });
    return rows.map((row) => ({
      month: row.entryDate.toISOString().slice(0, 7),
      amount: grantAmountOf(row.lines),
    }));
  }

  async accounts() {
    return this.prisma.researchFundAccount.findMany({ orderBy: { displayOrder: "asc" } });
  }

  async create(bookId: string, month: string, input: GrantWrite, userId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // why: READ COMMITTED では、同月の同時登録が両方とも 0 件を読んで通ってしまうので、直列化する
          const duplicates = await tx.researchFundJournalEntry.count({
            where: { bookId: BigInt(bookId), source: "grant", entryDate: monthRange(month) },
          });
          if (duplicates > 0)
            throw new GrantRegistrationError("この月の支給はすでに登録されています");
          const row = await tx.researchFundJournalEntry.create({
            data: {
              bookId: BigInt(bookId),
              entryDate: new Date(`${input.entryDate}T00:00:00.000Z`),
              description: input.description,
              status: input.status,
              source: "grant",
              hash: input.hash,
              createdById: userId,
              lines: { create: input.lines.map((line) => ({ ...line })) },
            },
          });
          return String(row.id);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002")
          throw new GrantRegistrationError("この月の支給はすでに登録されています");
        if (error.code === "P2034")
          throw new GrantRegistrationError("他の操作と競合しました。もう一度お試しください");
      }
      throw error;
    }
  }
}
