import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import {
  DocumentMaskingPolicy,
  type DocumentMasking,
  type DocumentMaskingStatus,
  type DocumentMaskingStatusCounts,
  type StalledMaskingDestination,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import { DocumentImageVersion } from "@/server/contexts/research-fund/domain/models/document-image-version";
import { MASKING_LABELS } from "@/server/contexts/research-fund/domain/models/masking-label";
import type { DocumentMaskingRegion } from "@/server/contexts/research-fund/domain/models/masking-region";
import type {
  ClaimedMaskingDocument,
  DocumentImages,
  DocumentMaskingRepository,
  StalledMaskingDocument,
} from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

const CLAIM_CANDIDATES = 5;

const CLEARED_CONFIRMATION = { maskingConfirmedAt: null, maskingConfirmedById: null };

const CLEARED_RESULT = {
  maskedRegionCount: null,
  maskingRegions: Prisma.DbNull,
  ...CLEARED_CONFIRMATION,
};

const ratio = z.number().min(0).max(1);
const storedRegionsSchema = z.array(
  z.object({
    page: z.number().int().positive(),
    x: ratio,
    y: ratio,
    width: ratio,
    height: ratio,
    label: z.enum(MASKING_LABELS),
  }),
);

export class PrismaDocumentMaskingRepository implements DocumentMaskingRepository {
  constructor(private prisma: PrismaClient) {}

  async findMaskedKey(bookId: string, documentId: string): Promise<string | null | undefined> {
    const row = await this.prisma.researchFundDocument.findFirst({
      where: { id: BigInt(documentId), bookId: BigInt(bookId) },
      select: { maskedKey: true },
    });
    return row ? row.maskedKey : undefined;
  }

  async hasPublishedEntry(bookId: string, documentId: string): Promise<boolean> {
    const count = await this.prisma.researchFundJournalEntry.count({
      where: { bookId: BigInt(bookId), documentId: BigInt(documentId), status: "published" },
    });
    return count > 0;
  }

  async findImages(bookId: string, documentId: string): Promise<DocumentImages | null> {
    const row = await this.prisma.researchFundDocument.findFirst({
      where: { id: BigInt(documentId), bookId: BigInt(bookId) },
      select: { storageKey: true, mime: true, maskedKey: true, maskingStatus: true },
    });
    if (!row) return null;
    const { maskingStatus, ...files } = row;
    return { ...files, status: maskingStatus };
  }

  async confirm(input: {
    bookId: string;
    documentId: string;
    images: DocumentImages;
    userId: string;
    confirmedAt: Date;
  }): Promise<boolean> {
    const { storageKey, maskedKey, status } = input.images;
    const result = await this.prisma.researchFundDocument.updateMany({
      where: {
        id: BigInt(input.documentId),
        bookId: BigInt(input.bookId),
        storageKey,
        maskedKey,
        maskingStatus: status,
      },
      data: { maskingConfirmedAt: input.confirmedAt, maskingConfirmedById: input.userId },
    });
    return result.count === 1;
  }

  async unconfirm(bookId: string, documentId: string): Promise<boolean> {
    const result = await this.prisma.researchFundDocument.updateMany({
      where: { id: BigInt(documentId), bookId: BigInt(bookId) },
      data: CLEARED_CONFIRMATION,
    });
    return result.count === 1;
  }

  async countConfirmed(statuses: readonly DocumentMaskingStatus[]): Promise<number> {
    return await this.prisma.researchFundDocument.count({
      where: { maskingStatus: { in: [...statuses] }, maskingConfirmedAt: { not: null } },
    });
  }

  async listByBook(bookId: string): Promise<DocumentMasking[]> {
    const rows = await this.prisma.researchFundDocument.findMany({
      where: { bookId: BigInt(bookId) },
      select: {
        id: true,
        maskingStatus: true,
        maskingError: true,
        maskedRegionCount: true,
        maskingRegions: true,
        maskedKey: true,
        maskingInstruction: true,
        storageKey: true,
        maskingConfirmedAt: true,
        maskingConfirmedBy: { select: { email: true } },
      },
      orderBy: { id: "asc" },
    });
    return rows.map((row) => ({
      documentId: row.id.toString(),
      status: row.maskingStatus,
      error: DocumentMaskingPolicy.visibleError(row.maskingStatus, row.maskingError),
      regionCount: row.maskedRegionCount,
      regions: toRegions(row.maskingRegions),
      hasMaskedVersion: row.maskedKey !== null,
      instruction: row.maskingInstruction,
      imageVersion: DocumentImageVersion.of(row),
      confirmation:
        row.maskingConfirmedAt === null
          ? null
          : {
              confirmedAt: row.maskingConfirmedAt.toISOString(),
              confirmedBy: row.maskingConfirmedBy?.email ?? null,
            },
    }));
  }

  async countUnfinished(): Promise<{ pending: number; running: number }> {
    const rows = await this.prisma.researchFundDocument.groupBy({
      by: ["maskingStatus"],
      where: { maskingStatus: { in: ["pending", "running"] } },
      _count: { _all: true },
    });
    const count = (status: "pending" | "running") =>
      rows.find((row) => row.maskingStatus === status)?._count._all ?? 0;
    return { pending: count("pending"), running: count("running") };
  }

  async countByStatus(): Promise<DocumentMaskingStatusCounts> {
    const rows = await this.prisma.researchFundDocument.groupBy({
      by: ["maskingStatus"],
      _count: { _all: true },
    });
    const counts: DocumentMaskingStatusCounts = { pending: 0, running: 0, succeeded: 0, failed: 0 };
    for (const row of rows) counts[row.maskingStatus] = row._count._all;
    return counts;
  }

  async requestAll(statuses: readonly DocumentMaskingStatus[]): Promise<number> {
    const result = await this.prisma.researchFundDocument.updateMany({
      where: { maskingStatus: { in: [...statuses] } },
      data: {
        maskingStatus: "pending",
        maskingStartedAt: null,
        maskingError: null,
        ...CLEARED_RESULT,
      },
    });
    return result.count;
  }

  async findStalled(staleBefore: Date): Promise<StalledMaskingDocument[]> {
    const rows = await this.prisma.researchFundDocument.findMany({
      where: {
        maskingStatus: "running",
        OR: [{ maskingStartedAt: null }, { maskingStartedAt: { lt: staleBefore } }],
      },
      orderBy: { id: "asc" },
      select: { id: true, maskingStartedAt: true, maskingError: true },
    });
    return rows.map((row) => ({
      documentId: row.id.toString(),
      startedAt: row.maskingStartedAt,
      error: row.maskingError,
    }));
  }

  async release(
    stalled: StalledMaskingDocument,
    destination: StalledMaskingDestination,
  ): Promise<boolean> {
    const result = await this.prisma.researchFundDocument.updateMany({
      where: {
        id: BigInt(stalled.documentId),
        maskingStatus: "running",
        maskingStartedAt: stalled.startedAt,
      },
      data: {
        maskingStatus: destination.status,
        maskingStartedAt: null,
        maskingError: destination.error,
        ...CLEARED_RESULT,
      },
    });
    return result.count === 1;
  }

  async claimNext(): Promise<ClaimedMaskingDocument | null> {
    const candidates = await this.prisma.researchFundDocument.findMany({
      where: { maskingStatus: "pending" },
      orderBy: { id: "asc" },
      take: CLAIM_CANDIDATES,
      select: { id: true, storageKey: true, mime: true, maskingInstruction: true },
    });
    for (const document of candidates) {
      const startedAt = new Date();
      const result = await this.prisma.researchFundDocument.updateMany({
        where: { id: document.id, storageKey: document.storageKey, maskingStatus: "pending" },
        data: { maskingStatus: "running", maskingStartedAt: startedAt },
      });
      if (result.count !== 1) continue;
      return {
        documentId: document.id.toString(),
        storageKey: document.storageKey,
        mime: document.mime,
        instruction: document.maskingInstruction,
        startedAt,
      };
    }
    return null;
  }

  async complete(input: {
    claimed: ClaimedMaskingDocument;
    maskedKey: string;
    regions: DocumentMaskingRegion[];
  }): Promise<{ recorded: true; replacedKey: string | null } | { recorded: false }> {
    const where = stillClaimed(input.claimed);
    return await this.prisma.$transaction(async (tx) => {
      const current = await tx.researchFundDocument.findFirst({
        where,
        select: { maskedKey: true },
      });
      if (!current) return { recorded: false as const };
      const result = await tx.researchFundDocument.updateMany({
        where,
        data: {
          maskingStatus: "succeeded",
          maskedKey: input.maskedKey,
          maskedRegionCount: input.regions.length,
          maskingRegions: input.regions.map(toStoredRegion),
          maskingError: null,
          ...CLEARED_CONFIRMATION,
        },
      });
      if (result.count !== 1) return { recorded: false as const };
      return { recorded: true as const, replacedKey: current.maskedKey };
    });
  }

  async fail(claimed: ClaimedMaskingDocument, error: string): Promise<void> {
    await this.prisma.researchFundDocument.updateMany({
      where: stillClaimed(claimed),
      data: { maskingStatus: "failed", maskingError: error, ...CLEARED_RESULT },
    });
  }

  async request(
    bookId: string,
    documentId: string,
    instruction: string | null,
    requestable: readonly DocumentMaskingStatus[],
  ): Promise<{ requested: true } | { requested: false; status: DocumentMaskingStatus } | null> {
    const where = { id: BigInt(documentId), bookId: BigInt(bookId) };
    const result = await this.prisma.researchFundDocument.updateMany({
      where: { ...where, maskingStatus: { in: [...requestable] } },
      data: {
        maskingStatus: "pending",
        maskingStartedAt: null,
        maskingError: null,
        ...CLEARED_RESULT,
        maskingInstruction: instruction,
      },
    });
    if (result.count === 1) return { requested: true };
    const current = await this.prisma.researchFundDocument.findFirst({
      where,
      select: { maskingStatus: true },
    });
    return current ? { requested: false, status: current.maskingStatus } : null;
  }
}

function toRegions(stored: unknown): DocumentMaskingRegion[] | null {
  const parsed = storedRegionsSchema.safeParse(stored);
  return parsed.success ? parsed.data : null;
}

function toStoredRegion(region: DocumentMaskingRegion) {
  const { page, x, y, width, height, label } = region;
  return { page, x, y, width, height, label };
}

function stillClaimed(claimed: ClaimedMaskingDocument) {
  return {
    id: BigInt(claimed.documentId),
    maskingStatus: "running" as const,
    maskingStartedAt: claimed.startedAt,
  };
}
