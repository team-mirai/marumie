import "server-only";
import { notFound } from "next/navigation";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { ExportSubmissionLedgerCsvUsecase } from "@/server/contexts/research-fund/application/usecases/export-submission-ledger-csv-usecase";
import { GetReceiptPrintManifestUsecase } from "@/server/contexts/research-fund/application/usecases/get-receipt-print-manifest-usecase";
import { GetSubmissionLedgerUsecase } from "@/server/contexts/research-fund/application/usecases/get-submission-ledger-usecase";
import type { ReceiptPrintScope } from "@/server/contexts/research-fund/domain/models/receipt-print";
import type { ParliamentHouse } from "@/server/contexts/research-fund/domain/models/submission-ledger";
import { PrismaSubmissionLedgerRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-submission-ledger.repository";
import { buildDocumentStorage } from "@/server/contexts/research-fund/infrastructure/storage/build-document-storage";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";

export async function loadSubmissionLedger(politicianId: string, bookId: string) {
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) notFound();
  const ledger = await new GetSubmissionLedgerUsecase(
    new PrismaSubmissionLedgerRepository(prisma),
  ).execute(target.bookId);
  if (!ledger) notFound();
  return { ...ledger, target };
}

export async function loadSubmissionLedgerCsv(
  politicianId: string,
  bookId: string,
  house: ParliamentHouse,
) {
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) return null;
  return new ExportSubmissionLedgerCsvUsecase(new PrismaSubmissionLedgerRepository(prisma)).execute(
    target.bookId,
    house,
  );
}

const RECEIPT_PRINT_URL_EXPIRES_IN = 3600;

export async function loadReceiptPrintManifest(
  politicianId: string,
  bookId: string,
  scope: ReceiptPrintScope,
) {
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) return null;
  return new GetReceiptPrintManifestUsecase(
    new PrismaSubmissionLedgerRepository(prisma),
    buildDocumentStorage(),
  ).execute(target.bookId, scope, RECEIPT_PRINT_URL_EXPIRES_IN);
}
