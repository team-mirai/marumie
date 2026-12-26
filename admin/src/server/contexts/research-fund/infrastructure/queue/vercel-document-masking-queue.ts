import "server-only";
import { handleCallback, send } from "@vercel/queue";
import type { DocumentMaskingQueue } from "@/server/contexts/research-fund/domain/repositories/document-masking-queue.interface";

// why: Vercel がメッセージを届ける先は admin/vercel.json の experimentalTriggers のトピック名で決まるので、同じ名前にする
const DOCUMENT_MASKING_TOPIC = "research-fund-document-masking";

class VercelDocumentMaskingQueue implements DocumentMaskingQueue {
  readonly enabled = true;

  async notify(): Promise<void> {
    try {
      await send(DOCUMENT_MASKING_TOPIC, { kind: "process-pending" });
    } catch (error) {
      console.error("[document-masking] キューに積めませんでした", error);
    }
  }
}

class DisabledDocumentMaskingQueue implements DocumentMaskingQueue {
  readonly enabled = false;

  async notify(): Promise<void> {}
}

// why: VERCEL_DEPLOYMENT_ID は Vercel 上のデプロイにだけ設定され、それ以外の環境では Vercel Queues を使えない
export function buildDocumentMaskingQueue(): DocumentMaskingQueue {
  return process.env.VERCEL_DEPLOYMENT_ID
    ? new VercelDocumentMaskingQueue()
    : new DisabledDocumentMaskingQueue();
}

const MAX_DELIVERIES = 3;

export function createDocumentMaskingCallback(run: () => Promise<void>) {
  return handleCallback(
    async () => {
      await run();
    },
    {
      // why: Vercel Queues はロックが切れると処理中でもメッセージを再配送するので、関数の実行時間の上限（300 秒）より長くする
      visibilityTimeoutSeconds: 360,
      retry: (_error, metadata) =>
        metadata.deliveryCount >= MAX_DELIVERIES ? { acknowledge: true } : { afterSeconds: 60 },
    },
  );
}
