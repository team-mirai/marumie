import "server-only";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingQueue } from "@/server/contexts/research-fund/domain/repositories/document-masking-queue.interface";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

interface RequestAllDocumentMaskingsResult {
  /** 作り直しの対象に戻した書類の数 */
  requested: number;
  /** キューに依頼した数（キューを使える環境だけ） */
  notified: number;
}

/**
 * 全議員室・全帳簿の書類の公開用の版を、まとめて作り直す対象に戻す（#2254）。
 * 隠す対象の定義や塗り方を変えたときに、作成済みの版を作り直すために管理者が使う。
 *
 * - 対象は作成済みと失敗の書類。作成中の書類は二重に作らないため戻さない
 * - 書類ごとの黒塗りへの追加の指示（#1867）は消さず、作り直しにも使う
 * - 戻した書類は、作り直しが終わるまで公開に使われない（公開に使えるのは作成済みだけ）
 * - 作るのはキューから呼ばれたサーバー側の処理で、1 件作るたびに次を依頼し、取りこぼしは定期実行が拾い直す。
 *   画面を閉じても、対象の書類が尽きるまで作り進める（#1812）
 */
export class RequestAllDocumentMaskingsUsecase {
  constructor(
    private repository: DocumentMaskingRepository,
    private queue: DocumentMaskingQueue,
  ) {}

  async execute(): Promise<RequestAllDocumentMaskingsResult> {
    const requested = await this.repository.requestAll(
      DocumentMaskingPolicy.bulkRegenerationStatuses,
    );
    if (requested === 0 || !this.queue.enabled) return { requested, notified: 0 };

    // 作成中の処理は終わると次を依頼するので、空いている枠の分だけ依頼すれば足りる。
    // 戻した時点で受付は済んでいるので、件数を数えられなくても失敗にしない（定期実行が拾い直す）
    let counts: { pending: number; running: number };
    try {
      counts = await this.repository.countUnfinished();
    } catch (error) {
      console.error("[document-masking] 一括の作り直しの依頼数を数えられませんでした", error);
      return { requested, notified: 0 };
    }
    const notified = Math.min(counts.pending, DocumentMaskingPolicy.claimableCount(counts.running));
    for (let i = 0; i < notified; i += 1) await this.queue.notify();
    return { requested, notified };
  }
}
