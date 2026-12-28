import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import { ExtractedReceipt } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import { JournalEntryHash } from "@/server/contexts/research-fund/domain/models/journal-entry-hash";
import {
  JournalReviewError,
  type JournalWrite,
  type ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import {
  DocumentReplacement,
  OPERABLE_STATES,
  type OperableState,
} from "@/server/contexts/research-fund/domain/models/journal-operation";
import {
  manualPayeeLink,
  type Payee,
  type PayeeInput,
} from "@/server/contexts/research-fund/domain/models/payee";
import { payeeAliasFromIssuer } from "@/server/contexts/research-fund/domain/models/payee-alias";
import { Publication } from "@/server/contexts/research-fund/domain/models/publication";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";
import type { LegalCategoryOverrideInput } from "@/server/contexts/research-fund/domain/models/legal-category-override";
import {
  legalCategoryOverrideSelect,
  loadLegalCategoryCatalog,
  overrideOf,
} from "@/server/contexts/research-fund/infrastructure/repositories/legal-category-catalog";
import type { LegalCategoryCatalog } from "@/shared/research-fund/legal-category";
import { EXPENSE_LINE, GRANT_LINE, twoLineAmountLineOf } from "@/shared/research-fund/journal-line";

const include = {
  lines: { include: { account: true } },
  legalCategoryOverride: legalCategoryOverrideSelect,
  document: {
    include: {
      scanJobs: {
        where: { status: "succeeded" as const },
        orderBy: { createdAt: "desc" as const },
        include: { prompt: true },
      },
    },
  },
} satisfies Prisma.ResearchFundJournalEntryInclude;
type Row = Prisma.ResearchFundJournalEntryGetPayload<{ include: typeof include }>;
const expenseWhere = {
  source: { in: ["manual", "scan"] },
  lines: { some: EXPENSE_LINE },
} satisfies Prisma.ResearchFundJournalEntryWhereInput;
const grantWhere = {
  source: "grant",
  lines: { some: GRANT_LINE },
} satisfies Prisma.ResearchFundJournalEntryWhereInput;
const listWhere = {
  OR: [expenseWhere, grantWhere],
} satisfies Prisma.ResearchFundJournalEntryWhereInput;
function model(row: Row, catalog: LegalCategoryCatalog): ReviewEntry | null {
  const amountLine = twoLineAmountLineOf(row.lines, row.source === "grant" ? "grant" : "expense");
  if (!amountLine) return null;
  const job = row.document?.scanJobs.find((j) => j.createdAt <= row.createdAt);
  return {
    id: String(row.id),
    entryDate: row.entryDate.toISOString().slice(0, 10),
    description: row.description,
    amount: amountLine.amount.toNumber(),
    accountKey: amountLine.accountKey,
    note: row.note ?? "",
    memo: row.memo ?? "",
    status: row.status,
    source: row.source,
    documentId: row.documentId === null ? null : String(row.documentId),
    splitGroup: row.splitGroup,
    updatedAt: row.updatedAt.toISOString(),
    model: job?.model ?? null,
    promptVersion: job?.prompt.version ?? null,
    advancedBy: row.advancedBy ?? null,
    settledAt: row.settledAt ? row.settledAt.toISOString().slice(0, 10) : null,
    payeeId: row.payeeId === null ? null : String(row.payeeId),
    payeeLinkSource: row.payeeLinkSource ?? null,
    receiptAbsent: row.receiptAbsent,
    receiptAbsenceReason: row.receiptAbsenceReason ?? null,
    receiptNumber: row.document?.receiptNumber ?? null,
    issuer: ExtractedReceipt.issuerOf(job?.rawJson),
    legalCategoryOverride: legalCategoryOverrideOfRow(row, catalog),
  };
}
function legalCategoryOverrideOfRow(row: Row, catalog: LegalCategoryCatalog) {
  const category = overrideOf(row, catalog);
  if (!category || !row.legalCategoryOverride) return null;
  return { ...category, reason: row.legalCategoryOverride.reason };
}
function data(input: JournalWrite) {
  return {
    entryDate: new Date(input.entryDate),
    description: input.description,
    note: input.note || null,
    memo: input.memo || null,
    status: input.status,
    hash: input.hash,
  };
}
async function unique<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      throw new JournalReviewError("同じ日付・金額・項目名の仕訳がすでに登録されています");
    throw error;
  }
}
const presence = (present: boolean) => (present ? { not: null } : null);
function guard(bookId: string, entry: ReviewEntry, state: OperableState) {
  return {
    id: BigInt(entry.id),
    bookId: BigInt(bookId),
    status: { in: [...state.statuses] },
    updatedAt: new Date(entry.updatedAt),
    ...(state.expenseOnly || entry.source !== "grant" ? expenseWhere : grantWhere),
    ...(state.settled === undefined ? {} : { settledAt: presence(state.settled) }),
    ...(state.hasDocument === undefined ? {} : { documentId: presence(state.hasDocument) }),
    ...(state.advanced === undefined ? {} : { advancedBy: presence(state.advanced) }),
    ...(state.receiptAbsent === undefined ? {} : { receiptAbsent: state.receiptAbsent }),
  } satisfies Prisma.ResearchFundJournalEntryWhereInput;
}
async function linkPayee(
  tx: Prisma.TransactionClient,
  bookId: string,
  entries: readonly ReviewEntry[],
  payeeId: string | null,
) {
  for (const entry of entries) {
    const link = manualPayeeLink(payeeId);
    const result = await tx.researchFundJournalEntry.updateMany({
      where: guard(bookId, entry, OPERABLE_STATES.setPayee),
      data: {
        payeeId: link.payeeId === null ? null : BigInt(link.payeeId),
        payeeLinkSource: link.source,
        payeeLinkConfidence: link.confidence,
        payeeLinkReason: link.reason,
      },
    });
    if (result.count !== 1)
      throw new JournalReviewError("仕訳が更新されました。画面を再読み込みしてください");
  }
  if (payeeId === null) return;
  const aliases = entries.flatMap((entry) => {
    const alias = payeeAliasFromIssuer(entry.issuer);
    return alias === null || entry.documentId === null
      ? []
      : [
          {
            payeeId: BigInt(payeeId),
            ...alias,
            source: "manual" as const,
            documentId: BigInt(entry.documentId),
          },
        ];
  });
  if (aliases.length > 0)
    await tx.researchFundPayeeAlias.createMany({ data: aliases, skipDuplicates: true });
}
export class PrismaJournalReviewRepository implements JournalReviewRepository {
  constructor(private prisma: PrismaClient) {}
  async list(bookId: string) {
    return this.models(
      await this.prisma.researchFundJournalEntry.findMany({
        where: { bookId: BigInt(bookId), ...listWhere },
        include,
        orderBy: [{ entryDate: "desc" }, { id: "asc" }],
      }),
    );
  }
  private async models(rows: readonly Row[]) {
    const catalog = await loadLegalCategoryCatalog(this.prisma, rows);
    return rows
      .map((row) => model(row, catalog))
      .filter((entry): entry is ReviewEntry => entry !== null);
  }
  async termStart(bookId: string) {
    const row = await this.prisma.researchFundBook.findUnique({
      where: { id: BigInt(bookId) },
      select: { politician: { select: { termStart: true } } },
    });
    return row ? row.politician.termStart.toISOString().slice(0, 10) : null;
  }
  async accounts() {
    return this.prisma.researchFundAccount.findMany({ orderBy: { displayOrder: "asc" } });
  }
  async find(bookId: string, id: string) {
    const row = await this.prisma.researchFundJournalEntry.findFirst({
      where: { bookId: BigInt(bookId), id: BigInt(id), ...listWhere },
      include,
    });
    return row ? ((await this.models([row]))[0] ?? null) : null;
  }
  async findMany(bookId: string, ids: readonly string[]) {
    return this.models(
      await this.prisma.researchFundJournalEntry.findMany({
        where: { bookId: BigInt(bookId), id: { in: ids.map((id) => BigInt(id)) }, ...expenseWhere },
        include,
      }),
    );
  }
  async legalCategoryOverrideAllowed(bookId: string) {
    const book = await this.prisma.researchFundBook.findUnique({
      where: { id: BigInt(bookId) },
      select: { allowLegalCategoryOverride: true },
    });
    return book?.allowLegalCategoryOverride ?? false;
  }
  // why: PostgreSQL は、更新の条件で参照しただけの帳簿の行をロックしない。許可の取り消し（PrismaBookRepository）と直列化するため、先に共有ロックを取る
  async setLegalCategoryOverride(
    bookId: string,
    entry: ReviewEntry,
    input: LegalCategoryOverrideInput | null,
    userId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM research_fund_books WHERE id = ${BigInt(bookId)} FOR SHARE`;
      const result = await tx.researchFundJournalEntry.updateMany({
        where: {
          ...guard(bookId, entry, OPERABLE_STATES.setLegalCategoryOverride),
          book: { allowLegalCategoryOverride: true },
        },
        data: { updatedAt: new Date() },
      });
      if (result.count !== 1)
        throw new JournalReviewError("仕訳か帳簿が更新されました。画面を再読み込みしてください");
      const entryId = BigInt(entry.id);
      if (input === null)
        await tx.researchFundLegalCategoryOverride.deleteMany({ where: { entryId } });
      else
        await tx.researchFundLegalCategoryOverride.upsert({
          where: { entryId },
          create: { entryId, ...input, createdById: userId },
          update: { ...input, createdById: userId },
        });
      const row = await tx.researchFundJournalEntry.findUniqueOrThrow({
        where: { id: entryId },
        select: { updatedAt: true },
      });
      return { updatedAt: row.updatedAt.toISOString() };
    });
  }
  async year(bookId: string) {
    return (
      (await this.prisma.researchFundBook.findUnique({ where: { id: BigInt(bookId) } }))
        ?.financialYear ?? null
    );
  }
  async create(bookId: string, input: JournalWrite, userId: string) {
    const row = await unique(() =>
      this.prisma.researchFundJournalEntry.create({
        data: {
          ...data(input),
          bookId: BigInt(bookId),
          source: "manual",
          createdById: userId,
          lines: { create: input.lines.map((l) => ({ ...l })) },
        },
      }),
    );
    return String(row.id);
  }
  async update(bookId: string, entry: ReviewEntry, input: JournalWrite) {
    return unique(() =>
      this.prisma.$transaction(async (tx) => {
        const result = await tx.researchFundJournalEntry.updateMany({
          where: guard(bookId, entry, OPERABLE_STATES.edit),
          data: data(input),
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
        const row = await tx.researchFundJournalEntry.findFirst({
          where: { id: BigInt(entry.id), bookId: BigInt(bookId) },
          include,
        });
        if (!row || !model(row, await loadLegalCategoryCatalog(tx, [row])))
          throw new JournalReviewError("この形式の仕訳は編集できません");
        await tx.researchFundJournalLine.deleteMany({ where: { entryId: BigInt(entry.id) } });
        await tx.researchFundJournalLine.createMany({
          data: input.lines.map((l) => ({ ...l, entryId: BigInt(entry.id) })),
        });
        return { updatedAt: row.updatedAt.toISOString() };
      }),
    );
  }
  async approveMany(bookId: string, entries: readonly ReviewEntry[]) {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        const result = await tx.researchFundJournalEntry.updateMany({
          where: guard(bookId, entry, OPERABLE_STATES.approve),
          data: { status: "approved" },
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
      }
    });
  }
  async discardMany(bookId: string, entries: readonly ReviewEntry[]) {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        const result = await tx.researchFundJournalEntry.deleteMany({
          where: guard(bookId, entry, OPERABLE_STATES.discard),
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
      }
    });
  }
  async revertManyToDraft(bookId: string, entries: readonly ReviewEntry[]) {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        const result = await tx.researchFundJournalEntry.updateMany({
          where: guard(bookId, entry, OPERABLE_STATES.revertToDraft),
          data: { status: "draft" },
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
      }
    });
  }
  // why: READ COMMITTED では、並行する取り下げが互いの取り下げ前の仕訳を公開中と数え、公開範囲を戻し損ねるので、帳簿の行を先にロックする
  async unpublish(bookId: string, entry: ReviewEntry) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM research_fund_books WHERE id = ${BigInt(bookId)} FOR UPDATE`;
      const result = await tx.researchFundJournalEntry.updateMany({
        where: guard(bookId, entry, OPERABLE_STATES.unpublish),
        data: { status: "approved", publishedAt: null },
      });
      if (result.count !== 1)
        throw new JournalReviewError("仕訳の状態が変わりました。画面を再読み込みしてください");
      const book = await tx.researchFundBook.findUnique({
        where: { id: BigInt(bookId) },
        select: { publishedThrough: true },
      });
      if (!book) return;
      const latest = await tx.researchFundJournalEntry.findFirst({
        where: { bookId: BigInt(bookId), status: "published" },
        orderBy: { entryDate: "desc" },
        select: { entryDate: true },
      });
      const current = book.publishedThrough?.toISOString().slice(0, 10) ?? null;
      const next = Publication.retreatPublishedThrough(
        current,
        latest?.entryDate.toISOString().slice(0, 10) ?? null,
      );
      if (next !== current)
        await tx.researchFundBook.update({
          where: { id: BigInt(bookId) },
          data: { publishedThrough: next === null ? null : new Date(next) },
        });
    });
  }
  async revertToDraft(bookId: string, entry: ReviewEntry) {
    const result = await this.prisma.researchFundJournalEntry.updateMany({
      where: guard(bookId, entry, OPERABLE_STATES.revertToDraft),
      data: { status: "draft" },
    });
    if (result.count !== 1)
      throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
  }
  async discard(bookId: string, entry: ReviewEntry) {
    const result = await this.prisma.researchFundJournalEntry.deleteMany({
      where: guard(bookId, entry, OPERABLE_STATES.discard),
    });
    if (result.count !== 1)
      throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
  }
  async advancers(bookId: string) {
    const book = await this.prisma.researchFundBook.findUnique({
      where: { id: BigInt(bookId) },
      select: { politicianId: true },
    });
    if (!book) return [];
    const rows = await this.prisma.researchFundJournalEntry.findMany({
      where: { book: { politicianId: book.politicianId }, advancedBy: { not: null } },
      distinct: ["advancedBy"],
      select: { advancedBy: true },
      orderBy: { advancedBy: "asc" },
    });
    return rows.flatMap((row) => (row.advancedBy === null ? [] : [row.advancedBy]));
  }
  async setAdvancedBy(bookId: string, entries: readonly ReviewEntry[], advancedBy: string | null) {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        const result = await tx.researchFundJournalEntry.updateMany({
          where: guard(bookId, entry, OPERABLE_STATES.setAdvancedBy),
          data: { advancedBy },
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新されました。画面を再読み込みしてください");
      }
    });
  }
  async setReceiptAbsent(bookId: string, entry: ReviewEntry, receiptAbsent: boolean) {
    const result = await this.prisma.researchFundJournalEntry.updateMany({
      where: guard(bookId, entry, OPERABLE_STATES.setReceiptAbsent),
      data: receiptAbsent ? { receiptAbsent } : { receiptAbsent, receiptAbsenceReason: null },
    });
    if (result.count !== 1)
      throw new JournalReviewError("仕訳が更新されました。画面を再読み込みしてください");
  }
  async setReceiptAbsenceReason(bookId: string, entry: ReviewEntry, reason: string | null) {
    const result = await this.prisma.researchFundJournalEntry.updateMany({
      where: guard(bookId, entry, OPERABLE_STATES.setReceiptAbsenceReason),
      data: { receiptAbsenceReason: reason },
    });
    if (result.count !== 1)
      throw new JournalReviewError("仕訳が更新されました。画面を再読み込みしてください");
  }
  async attachDocument(
    bookId: string,
    entry: ReviewEntry,
    document: { storageKey: string; mime: string; originalFilename: string },
  ) {
    await unique(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.researchFundDocument.create({
          data: { ...document, bookId: BigInt(bookId) },
          select: { id: true },
        });
        const hash = JournalEntryHash.generate({
          entryDate: entry.entryDate,
          amount: entry.amount,
          description: entry.description,
          documentId: String(created.id),
        });
        if (hash.status === "invalid") throw new JournalReviewError(hash.errors[0].message);
        const result = await tx.researchFundJournalEntry.updateMany({
          where: guard(bookId, entry, OPERABLE_STATES.attachDocument),
          data: { documentId: created.id, hash: hash.value },
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
      }),
    );
  }
  async replaceDocument(
    bookId: string,
    entry: ReviewEntry,
    document: { storageKey: string; mime: string; originalFilename: string },
  ) {
    if (entry.documentId === null) throw new JournalReviewError("書類の無い仕訳です");
    const documentId = BigInt(entry.documentId);
    return await this.prisma.$transaction(async (tx) => {
      // why: READ COMMITTED では、数えた後に読み取りジョブが入りうるので、ジョブの作成・再キューもロックする書類の行を先にロックする
      await tx.$queryRaw`SELECT id FROM research_fund_documents WHERE id = ${documentId} FOR UPDATE`;
      const current = await tx.researchFundDocument.findFirst({
        where: { id: documentId, bookId: BigInt(bookId) },
        select: { storageKey: true, maskedKey: true },
      });
      if (!current) throw new JournalReviewError("書類が見つかりません");
      const reading = await tx.researchFundScanJob.count({
        where: { documentId, status: { in: [...DocumentReplacement.readingJobStatuses] } },
      });
      const readingRejection = DocumentReplacement.readingRejection(reading);
      if (readingRejection) throw new JournalReviewError(readingRejection);
      const touched = await tx.researchFundJournalEntry.updateMany({
        where: { ...guard(bookId, entry, OPERABLE_STATES.replaceDocument), documentId },
        data: { updatedAt: new Date() },
      });
      if (touched.count !== 1)
        throw new JournalReviewError("仕訳が更新・公開されました。画面を再読み込みしてください");
      await tx.researchFundJournalEntry.updateMany({
        where: { documentId, bookId: BigInt(bookId), id: { not: BigInt(entry.id) } },
        data: { updatedAt: new Date() },
      });
      const published = await tx.researchFundJournalEntry.count({
        where: { documentId, status: "published" },
      });
      const publishedRejection = DocumentReplacement.publishedEntriesRejection(published);
      if (publishedRejection) throw new JournalReviewError(publishedRejection);
      await tx.researchFundDocument.update({
        where: { id: documentId },
        data: {
          ...document,
          maskedKey: null,
          maskingStatus: DocumentReplacement.maskingStatusAfterReplacement,
          maskingStartedAt: null,
          maskingError: null,
          maskedRegionCount: null,
          maskingRegions: Prisma.DbNull,
          maskingRevision: Prisma.DbNull,
          maskingConfirmedAt: null,
          maskingConfirmedById: null,
        },
      });
      return current;
    });
  }
  async politicianId(bookId: string) {
    const book = await this.prisma.researchFundBook.findUnique({
      where: { id: BigInt(bookId) },
      select: { politicianId: true },
    });
    return book ? String(book.politicianId) : null;
  }
  // why: DB の外部キーは支払先の存在しか見ないので、帳簿と同じ議員の支払先かをここで確かめる（#1674）
  async setPayee(bookId: string, entries: readonly ReviewEntry[], payeeId: string | null) {
    await this.prisma.$transaction(async (tx) => {
      if (payeeId !== null) {
        const owned = await tx.researchFundPayee.count({
          where: { id: BigInt(payeeId), politician: { books: { some: { id: BigInt(bookId) } } } },
        });
        if (owned !== 1) throw new JournalReviewError("支払先が見つかりません");
      }
      await linkPayee(tx, bookId, entries, payeeId);
    });
  }
  async createPayeeAndSetPayee(
    bookId: string,
    entries: readonly ReviewEntry[],
    politicianId: string,
    input: PayeeInput,
  ): Promise<Payee> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const row = await tx.researchFundPayee.create({
          data: { ...input, politicianId: BigInt(politicianId) },
        });
        await linkPayee(tx, bookId, entries, String(row.id));
        return {
          id: String(row.id),
          politicianId: String(row.politicianId),
          name: row.name,
          postalCode: row.postalCode,
          address: row.address,
          invoiceRegistrationNumber: row.invoiceRegistrationNumber,
        };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new JournalReviewError("同じ名称・住所の支払先がすでに登録されています");
      throw error;
    }
  }
  async settleMany(bookId: string, entries: readonly ReviewEntry[], settledAt: string) {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        const result = await tx.researchFundJournalEntry.updateMany({
          where: guard(bookId, entry, OPERABLE_STATES.settle),
          data: { settledAt: new Date(`${settledAt}T00:00:00.000Z`) },
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新されました。画面を再読み込みしてください");
      }
    });
  }
  async unsettleMany(bookId: string, entries: readonly ReviewEntry[]) {
    await this.prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        const result = await tx.researchFundJournalEntry.updateMany({
          where: guard(bookId, entry, OPERABLE_STATES.unsettle),
          data: { settledAt: null },
        });
        if (result.count !== 1)
          throw new JournalReviewError("仕訳が更新されました。画面を再読み込みしてください");
      }
    });
  }
}
