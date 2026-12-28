import "server-only";
import { revalidatePath } from "next/cache";
import { ConfirmDocumentMaskingUsecase } from "@/server/contexts/research-fund/application/usecases/confirm-document-masking-usecase";
import { GetDocumentMaskingRegenerationProgressUsecase } from "@/server/contexts/research-fund/application/usecases/get-document-masking-regeneration-progress-usecase";
import { GetMaskedDocumentUsecase } from "@/server/contexts/research-fund/application/usecases/get-masked-document-usecase";
import { ProcessDocumentMaskingUsecase } from "@/server/contexts/research-fund/application/usecases/process-document-masking-usecase";
import { RecoverDocumentMaskingUsecase } from "@/server/contexts/research-fund/application/usecases/recover-document-masking-usecase";
import { RenderDocumentPageUsecase } from "@/server/contexts/research-fund/application/usecases/render-document-page-usecase";
import { RequestAllDocumentMaskingsUsecase } from "@/server/contexts/research-fund/application/usecases/request-all-document-maskings-usecase";
import { RequestDocumentMaskingRevisionUsecase } from "@/server/contexts/research-fund/application/usecases/request-document-masking-revision-usecase";
import { RequestDocumentMaskingUsecase } from "@/server/contexts/research-fund/application/usecases/request-document-masking-usecase";
import { UnconfirmDocumentMaskingUsecase } from "@/server/contexts/research-fund/application/usecases/unconfirm-document-masking-usecase";
import { ReceiptMaskingRevisionService } from "@/server/contexts/research-fund/application/services/receipt-masking-revision-service";
import { RefreshPublicReceiptsUsecase } from "@/server/contexts/research-fund/application/usecases/refresh-public-receipts-usecase";
import { ReceiptMaskingService } from "@/server/contexts/research-fund/application/services/receipt-masking-service";
import { VercelAIMaskingRevisionAdvisor } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-masking-revision-advisor";
import { VercelAIPersonalInfoRegionDetector } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-region-detector";
import { VercelAIPersonalInfoTextSelector } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-text-selector";
import { PaddleOcrPageTextReader } from "@/server/contexts/research-fund/infrastructure/ocr/paddle-ocr-page-text-reader";
import { PdfiumDocumentRasterCodec } from "@/server/contexts/research-fund/infrastructure/raster/pdfium-document-raster-codec";
import { buildDocumentMaskingQueue } from "@/server/contexts/research-fund/infrastructure/queue/vercel-document-masking-queue";
import { PrismaDocumentMaskingRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-document-masking.repository";
import { buildDocumentStorage } from "@/server/contexts/research-fund/infrastructure/storage/build-document-storage";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { WebappCacheInvalidator } from "@/server/contexts/shared/infrastructure/services/webapp-cache-invalidator";

function buildProcessDocumentMaskingUsecase(): ProcessDocumentMaskingUsecase {
  return new ProcessDocumentMaskingUsecase(
    new PrismaDocumentMaskingRepository(prisma),
    buildDocumentStorage(),
    new ReceiptMaskingService(
      new PdfiumDocumentRasterCodec(),
      new PaddleOcrPageTextReader(),
      new VercelAIPersonalInfoTextSelector(),
      new VercelAIPersonalInfoRegionDetector(),
    ),
    buildDocumentMaskingQueue(),
    new ReceiptMaskingRevisionService(
      new PdfiumDocumentRasterCodec(),
      new PaddleOcrPageTextReader(),
      new VercelAIMaskingRevisionAdvisor(),
    ),
  );
}

function buildRecoverDocumentMaskingUsecase(): RecoverDocumentMaskingUsecase {
  return new RecoverDocumentMaskingUsecase(
    new PrismaDocumentMaskingRepository(prisma),
    buildDocumentMaskingQueue(),
    buildProcessDocumentMaskingUsecase(),
  );
}

export async function notifyDocumentMasking(): Promise<void> {
  await buildDocumentMaskingQueue().notify();
}

export function buildRequestDocumentMaskingUsecase(): RequestDocumentMaskingUsecase {
  return new RequestDocumentMaskingUsecase(new PrismaDocumentMaskingRepository(prisma));
}

export function buildRequestDocumentMaskingRevisionUsecase(): RequestDocumentMaskingRevisionUsecase {
  return new RequestDocumentMaskingRevisionUsecase(new PrismaDocumentMaskingRepository(prisma));
}

export function buildConfirmDocumentMaskingUsecase(): ConfirmDocumentMaskingUsecase {
  return new ConfirmDocumentMaskingUsecase(new PrismaDocumentMaskingRepository(prisma));
}

export function buildUnconfirmDocumentMaskingUsecase(): UnconfirmDocumentMaskingUsecase {
  return new UnconfirmDocumentMaskingUsecase(new PrismaDocumentMaskingRepository(prisma));
}

export function buildRefreshPublicReceiptsUsecase(): RefreshPublicReceiptsUsecase {
  return new RefreshPublicReceiptsUsecase(
    new PrismaDocumentMaskingRepository(prisma),
    new WebappCacheInvalidator(),
  );
}

export function buildRequestAllDocumentMaskingsUsecase(): RequestAllDocumentMaskingsUsecase {
  return new RequestAllDocumentMaskingsUsecase(
    new PrismaDocumentMaskingRepository(prisma),
    buildDocumentMaskingQueue(),
  );
}

export async function loadDocumentMaskingRegenerationProgress() {
  return await new GetDocumentMaskingRegenerationProgressUsecase(
    new PrismaDocumentMaskingRepository(prisma),
  ).execute();
}

export async function loadMaskedDocument(politicianId: string, bookId: string, documentId: string) {
  if (!(await requireJournalTarget(politicianId, bookId))) return null;
  const result = await new GetMaskedDocumentUsecase(
    new PrismaDocumentMaskingRepository(prisma),
    buildDocumentStorage(),
  ).execute({ bookId, documentId, expiresIn: 300 });
  return result.status === "valid" ? { signedUrl: result.value.signedUrl } : null;
}

export async function loadDocumentPage(
  politicianId: string,
  input: {
    bookId: string;
    documentId: string;
    version: "original" | "masked";
    imageVersion: string;
    page: number;
    thumbnail: boolean;
  },
) {
  if (!(await requireJournalTarget(politicianId, input.bookId))) return null;
  return await new RenderDocumentPageUsecase(
    new PrismaDocumentMaskingRepository(prisma),
    buildDocumentStorage(),
    new PdfiumDocumentRasterCodec(),
  ).execute(input);
}

export async function processDocumentMaskingFromQueue(): Promise<void> {
  const result = await buildProcessDocumentMaskingUsecase().execute();
  if (result.processed > 0) revalidatePath("/(auth)", "layout");
}

export async function recoverDocumentMasking() {
  const result = await buildRecoverDocumentMaskingUsecase().execute();
  if (result.processed > 0 || result.failedStale > 0) revalidatePath("/(auth)", "layout");
  return result;
}
