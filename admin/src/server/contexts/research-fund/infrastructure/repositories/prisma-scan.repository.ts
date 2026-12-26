import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  ScanBatchView,
  ScanJobStatus,
} from "@/server/contexts/research-fund/domain/models/scan-batch";
import { inheritedAdvancedBy } from "@/server/contexts/research-fund/domain/models/advance";
import { ScanJobError } from "@/server/contexts/research-fund/domain/models/scan-job";
import {
  REREADABLE_STATUS,
  type RereadCandidate,
} from "@/server/contexts/research-fund/domain/models/scan-reread";
import type {
  ClaimedScanJob,
  CreateRereadBatchInput,
  CreateScanBatchInput,
  ScanRepository,
} from "@/server/contexts/research-fund/domain/repositories/scan-repository.interface";
import {
  inheritedPayeeLink,
  invoiceRegistrationNumbersConflict,
  type Payee,
  type PayeeInput,
  type PayeeLink,
  rereadPayeeLink,
} from "@/server/contexts/research-fund/domain/models/payee";
import type { PayeeAliasName } from "@/server/contexts/research-fund/domain/models/payee-alias";
import type { ResearchFundAccount } from "@/server/contexts/research-fund/domain/models/journal-posting";
import type { ScanDraftEntry } from "@/server/contexts/research-fund/domain/services/scan-journal-builder";

export class PrismaScanRepository implements ScanRepository {
  constructor(private prisma: PrismaClient) {}

  async createBatch(input: CreateScanBatchInput): Promise<string> {
    const bookId = BigInt(input.bookId);
    return await this.prisma.$transaction(async (tx) => {
      const batch = await tx.researchFundScanBatch.create({
        data: { bookId, uploadedById: input.uploadedById },
      });
      for (const document of input.documents) {
        const created = await tx.researchFundDocument.create({
          data: {
            bookId,
            batchId: batch.id,
            storageKey: document.storageKey,
            mime: document.mime,
            originalFilename: document.originalFilename,
          },
        });
        await tx.researchFundScanJob.create({
          data: {
            batchId: batch.id,
            documentId: created.id,
            promptId: BigInt(input.promptId),
            model: input.model,
          },
        });
      }
      return batch.id.toString();
    });
  }

  async createRereadBatch(input: CreateRereadBatchInput): Promise<string> {
    const bookId = BigInt(input.bookId);
    const documentIds = input.documentIds.map((documentId) => BigInt(documentId));
    return await this.prisma.$transaction(async (tx) => {
      // why: READ COMMITTED では、書類の差し替えが読み取り中のジョブを数えた後にジョブが入りうるので、差し替えもロックする書類の行を先にロックする（#1827）
      await tx.$queryRaw`
        SELECT id FROM research_fund_documents
        WHERE id IN (${Prisma.join(documentIds)})
        ORDER BY id
        FOR UPDATE
      `;
      const batch = await tx.researchFundScanBatch.create({
        data: { bookId, uploadedById: input.uploadedById },
      });
      await tx.researchFundScanJob.createMany({
        data: documentIds.map((documentId) => ({
          batchId: batch.id,
          documentId,
          promptId: BigInt(input.promptId),
          model: input.model,
          rereadInstruction: input.instruction,
        })),
      });
      return batch.id.toString();
    });
  }

  async findRereadCandidates(bookId: string, entryIds: string[]): Promise<RereadCandidate[]> {
    const selected = await this.prisma.researchFundJournalEntry.findMany({
      where: {
        bookId: BigInt(bookId),
        id: { in: entryIds.map((id) => BigInt(id)) },
        status: REREADABLE_STATUS,
        documentId: { not: null },
      },
      select: { documentId: true },
      distinct: ["documentId"],
      orderBy: { documentId: "asc" },
    });
    const documentIds = selected.flatMap((row) =>
      row.documentId === null ? [] : [row.documentId],
    );
    if (documentIds.length === 0) return [];
    const reviewed = await this.prisma.researchFundJournalEntry.findMany({
      where: {
        bookId: BigInt(bookId),
        documentId: { in: documentIds },
        status: { not: REREADABLE_STATUS },
      },
      select: { documentId: true },
      distinct: ["documentId"],
    });
    const reviewedIds = new Set(reviewed.map((row) => row.documentId?.toString()));
    return documentIds.map((documentId) => ({
      documentId: documentId.toString(),
      hasReviewedEntries: reviewedIds.has(documentId.toString()),
    }));
  }

  async listBatches(bookId: string): Promise<ScanBatchView[]> {
    const rows = await this.prisma.researchFundScanBatch.findMany({
      where: { bookId: BigInt(bookId) },
      orderBy: { id: "desc" },
      include: {
        jobs: {
          orderBy: { id: "asc" },
          include: {
            document: { select: { originalFilename: true, mime: true } },
          },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id.toString(),
      createdAt: row.createdAt.toISOString(),
      jobs: row.jobs.map((job) => ({
        id: job.id.toString(),
        documentId: job.documentId.toString(),
        status: job.status as ScanJobStatus,
        originalFilename: job.document.originalFilename,
        mime: job.document.mime,
        summary: summarizeRawJson(job.rawJson),
        error: job.error,
      })),
    }));
  }

  async countUnfinished(bookId: string): Promise<{ queued: number; running: number }> {
    const rows = await this.prisma.researchFundScanJob.groupBy({
      by: ["status"],
      where: { batch: { bookId: BigInt(bookId) }, status: { in: ["queued", "running"] } },
      _count: { _all: true },
    });
    const count = (status: "queued" | "running") =>
      rows.find((row) => row.status === status)?._count._all ?? 0;
    return { queued: count("queued"), running: count("running") };
  }

  async claimJobs(bookId: string, limit: number): Promise<ClaimedScanJob[]> {
    const candidates = await this.prisma.researchFundScanJob.findMany({
      where: { batch: { bookId: BigInt(bookId) }, status: "queued" },
      orderBy: { id: "asc" },
      take: limit,
      include: {
        document: { select: { id: true, storageKey: true, mime: true, originalFilename: true } },
        prompt: { select: { body: true } },
      },
    });
    const claimed: ClaimedScanJob[] = [];
    for (const job of candidates) {
      const result = await this.prisma.researchFundScanJob.updateMany({
        where: { id: job.id, status: "queued" },
        data: { status: "running", startedAt: new Date(), error: null },
      });
      if (result.count !== 1) continue;
      claimed.push({
        id: job.id.toString(),
        documentId: job.document.id.toString(),
        storageKey: job.document.storageKey,
        mime: job.document.mime,
        originalFilename: job.document.originalFilename,
        officePrompt: job.prompt.body,
        rereadInstruction: job.rereadInstruction,
      });
    }
    return claimed;
  }

  async releaseStaleJobs(bookId: string, staleBefore: Date): Promise<number> {
    const result = await this.prisma.researchFundScanJob.updateMany({
      where: {
        batch: { bookId: BigInt(bookId) },
        status: "running",
        OR: [{ startedAt: null }, { startedAt: { lt: staleBefore } }],
      },
      data: { status: "queued", startedAt: null },
    });
    return result.count;
  }

  async completeJob(input: {
    bookId: string;
    jobId: string;
    documentId: string;
    rawJson: unknown;
    entries: ScanDraftEntry[];
    userId: string;
    replaceDrafts: boolean;
    payeeId: string | null;
    newPayee: PayeeInput | null;
    payeeAlias: PayeeAliasName | null;
  }): Promise<void> {
    const bookId = BigInt(input.bookId);
    const documentId = BigInt(input.documentId);
    const entries = new Map<string, ScanDraftEntry>();
    for (const entry of input.entries) if (!entries.has(entry.hash)) entries.set(entry.hash, entry);
    await this.prisma.$transaction(async (tx) => {
      let advancedBy: string | null = null;
      let inheritedPayee: PayeeLink | null = null;
      if (input.replaceDrafts) {
        // why: READ COMMITTED では、並行する読み直しが互いの新しい下書きを見られず両方の結果が残るので、書類の行をロックして直列化する
        await tx.$queryRaw`SELECT id FROM research_fund_documents WHERE id = ${documentId} FOR UPDATE`;
        // why: 書類の行ロックは、書類を参照しない立替者・支払先の更新を止めない。下書きの行もロックしないと、読んだ後にコミットされた値を取りこぼす
        await tx.$queryRaw`
          SELECT id FROM research_fund_journal_entries
          WHERE book_id = ${bookId} AND document_id = ${documentId} AND status = 'draft'
          FOR UPDATE
        `;
        const replaced = await tx.researchFundJournalEntry.findMany({
          where: { bookId, documentId, status: "draft" },
          select: { advancedBy: true, payeeId: true, payeeLinkSource: true },
        });
        advancedBy = inheritedAdvancedBy(replaced.map((row) => row.advancedBy)).advancedBy;
        inheritedPayee = inheritedPayeeLink(
          replaced.map((row) => ({
            payeeId: row.payeeId === null ? null : row.payeeId.toString(),
            payeeLinkSource: row.payeeLinkSource,
          })),
        );
        await tx.researchFundJournalEntry.deleteMany({
          where: { bookId, documentId, status: "draft" },
        });
        const reviewed = await tx.researchFundJournalEntry.count({
          where: { bookId, documentId, status: { not: "draft" } },
        });
        if (reviewed > 0)
          throw new ScanJobError(
            "確認済・公開中の仕訳があるため、読み直した結果で置き換えませんでした",
          );
      }
      const link = rereadPayeeLink(inheritedPayee, input.payeeId);
      // why: DB の外部キーは支払先の存在しか見ないので、帳簿と同じ議員の支払先かをここで確かめる（#1674）
      const payee =
        link !== null &&
        (await tx.researchFundPayee.count({
          where: { id: BigInt(link.payeeId), politician: { books: { some: { id: bookId } } } },
        })) === 1
          ? link
          : input.newPayee === null
            ? null
            : await registerPayee(tx, bookId, input.newPayee);
      if (payee !== null && input.payeeAlias !== null)
        await tx.researchFundPayeeAlias.createMany({
          data: [
            {
              payeeId: BigInt(payee.payeeId),
              ...input.payeeAlias,
              source: payee.source,
              documentId,
            },
          ],
          skipDuplicates: true,
        });
      const created = await tx.researchFundJournalEntry.createManyAndReturn({
        data: [...entries.values()].map((entry) => ({
          bookId,
          entryDate: new Date(`${entry.entryDate}T00:00:00.000Z`),
          description: entry.description,
          status: entry.status,
          source: "scan",
          documentId,
          splitGroup: entry.splitGroup,
          note: entry.note,
          memo: entry.memo,
          advancedBy,
          payeeId: payee === null ? null : BigInt(payee.payeeId),
          payeeLinkSource: payee?.source ?? null,
          hash: entry.hash,
          createdById: input.userId,
        })),
        skipDuplicates: true,
        select: { id: true, hash: true },
      });
      const lines = created.flatMap((row) =>
        (entries.get(row.hash)?.lines ?? []).map((line) => ({ ...line, entryId: row.id })),
      );
      if (lines.length > 0) await tx.researchFundJournalLine.createMany({ data: lines });
      await tx.researchFundScanJob.update({
        where: { id: BigInt(input.jobId) },
        data: {
          status: "succeeded",
          rawJson: input.rawJson as Prisma.InputJsonValue,
          error: null,
          finishedAt: new Date(),
        },
      });
    });
  }

  async failJob(jobId: string, error: string, rawJson?: unknown): Promise<void> {
    await this.prisma.researchFundScanJob.update({
      where: { id: BigInt(jobId) },
      data: {
        status: "failed",
        error: error.slice(0, 500),
        finishedAt: new Date(),
        ...(rawJson === undefined ? {} : { rawJson: rawJson as Prisma.InputJsonValue }),
      },
    });
  }

  async findJobStatus(bookId: string, jobId: string): Promise<ScanJobStatus | null> {
    const job = await this.prisma.researchFundScanJob.findFirst({
      where: { id: BigInt(jobId), batch: { bookId: BigInt(bookId) } },
      select: { status: true },
    });
    return job ? (job.status as ScanJobStatus) : null;
  }

  async requeueJob(bookId: string, jobId: string, from: ScanJobStatus): Promise<boolean> {
    return await this.prisma.$transaction(async (tx) => {
      // why: READ COMMITTED では、書類の差し替えが読み取り中のジョブを数えた後にジョブが戻りうるので、差し替えもロックする書類の行を先にロックする（#1827）
      await tx.$queryRaw`
        SELECT d.id FROM research_fund_documents d
        JOIN research_fund_scan_jobs j ON j.document_id = d.id
        WHERE j.id = ${BigInt(jobId)}
        FOR UPDATE OF d
      `;
      const result = await tx.researchFundScanJob.updateMany({
        where: { id: BigInt(jobId), batch: { bookId: BigInt(bookId) }, status: from },
        data: { status: "queued", error: null, startedAt: null, finishedAt: null },
      });
      return result.count === 1;
    });
  }

  async payees(bookId: string): Promise<(Payee & { aliases: string[] })[]> {
    const rows = await this.prisma.researchFundPayee.findMany({
      where: { politician: { books: { some: { id: BigInt(bookId) } } } },
      include: { aliases: { select: { normalizedName: true }, orderBy: { id: "asc" } } },
      orderBy: { id: "asc" },
    });
    return rows.map((row) => ({
      id: String(row.id),
      politicianId: String(row.politicianId),
      name: row.name,
      postalCode: row.postalCode,
      address: row.address,
      invoiceRegistrationNumber: row.invoiceRegistrationNumber,
      aliases: row.aliases.map((alias) => alias.normalizedName),
    }));
  }

  async accounts(): Promise<ResearchFundAccount[]> {
    const rows = await this.prisma.researchFundAccount.findMany({
      select: { key: true, type: true },
      orderBy: { displayOrder: "asc" },
    });
    return rows.map((row) => ({ key: row.key, type: row.type }));
  }
}

function summarizeRawJson(rawJson: unknown): string | null {
  if (!isRecord(rawJson)) return null;
  const items = Array.isArray(rawJson.items) ? rawJson.items.filter(isRecord) : [];
  const head = items[0];
  if (!head) return null;
  const item = typeof head.item === "string" ? head.item : "明細";
  const amount = typeof head.amount === "number" ? `¥${head.amount.toLocaleString("ja-JP")}` : "";
  const rest = items.length > 1 ? ` ほか${items.length - 1}件` : "";
  const date = typeof rawJson.date === "string" ? `${rawJson.date.replaceAll("-", ".")}・` : "";
  return `${date}${item}${amount ? ` ${amount}` : ""}${rest}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function registerPayee(
  tx: Prisma.TransactionClient,
  bookId: bigint,
  input: PayeeInput,
): Promise<PayeeLink | null> {
  const { politicianId } = await tx.researchFundBook.findUniqueOrThrow({
    where: { id: bookId },
    select: { politicianId: true },
  });
  await tx.researchFundPayee.createMany({
    data: [{ ...input, politicianId }],
    skipDuplicates: true,
  });
  const row = await tx.researchFundPayee.findUniqueOrThrow({
    where: {
      politicianId_name_address: { politicianId, name: input.name, address: input.address },
    },
    select: { id: true, invoiceRegistrationNumber: true },
  });
  if (
    invoiceRegistrationNumbersConflict(
      row.invoiceRegistrationNumber,
      input.invoiceRegistrationNumber,
    )
  )
    return null;
  return { payeeId: String(row.id), source: "ai" };
}
