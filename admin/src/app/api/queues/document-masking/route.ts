import { createDocumentMaskingCallback } from "@/server/contexts/research-fund/infrastructure/queue/vercel-document-masking-queue";
import { processDocumentMaskingFromQueue } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";

// why: Vercel の関数は既定の実行時間を超えると打ち切られる
export const maxDuration = 300;

export const POST = createDocumentMaskingCallback(processDocumentMaskingFromQueue);
