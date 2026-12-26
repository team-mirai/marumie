import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

/**
 * 書類の公開用の版（全ページを画像にして組み直し、個人情報を黒塗りした PDF）の状態（#1802）。
 * - pending: 未作成（作り直しの依頼を受けたものを含む）。キューから呼ばれたサーバー側の処理が順に作る（#1812）
 * - running: 作成中
 * - succeeded: 作成済み
 * - failed: 失敗（理由を残す。作り直しの依頼で pending に戻る）
 *
 * pending / running のときの masking_error は、前回の作成が途中で止まって作り直していることを示す
 * （同じ書類で止まり続けたら失敗にして、際限なく作り直さないため）。画面には失敗のときだけ出す。
 */
export type DocumentMaskingStatus = "pending" | "running" | "succeeded" | "failed";

/** 画面に出す、書類ごとの公開用の版の状態 */
export interface DocumentMasking {
  documentId: string;
  status: DocumentMaskingStatus;
  /** 失敗したときの理由。失敗以外では null */
  error: string | null;
  /** 黒塗りした箇所の数。作成済みのときだけ値を持つ */
  regionCount: number | null;
  /** 公開用の版のファイルがあるか。作り直しの間・作り直しに失敗したときは前の版が残る */
  hasMaskedVersion: boolean;
  /** 作り直すときに付けた、この書類の黒塗りへの追加の指示（前回の 1 件）。無ければ null（#1867） */
  instruction: string | null;
}

/** 黒塗りへの追加の指示の上限文字数。黒塗りのプロンプトに添えるので長すぎる指示は受け付けない */
export const MASKING_INSTRUCTION_MAX_LENGTH = 1000;

/**
 * 同時に running でいてよい書類の数の目安。1 書類あたりページ数ぶん LLM を呼ぶので、
 * キューから並んで届いても LLM を一度に呼びすぎないよう、これだけ running があれば新たに着手しない。
 * 着手しなかった分は、作成中の処理が終わったときに次を呼ぶので取りこぼさない（#1812）。
 */
export const MASKING_MAX_RUNNING = 3;

/**
 * running のまま放置された書類を失効とみなすまでの時間。関数の実行時間の上限（300 秒）より長くし、
 * まだ動いている作成を待機に戻さないようにする。定期実行（5 分ごと）と合わせて、止まった書類が
 * おおむね 10 分ほどで作り直しの対象になるよう短めにとる。
 */
export const MASKING_STALE_MS = 6 * 60 * 1000;

/**
 * 黒塗りできる書類のページ数の上限。LLM をページごとに順に呼ぶので、関数の実行時間の上限に収まるようにする
 */
export const MAX_MASKING_PAGES = 20;

/** 失敗理由として残す文字数の上限 */
const MAX_ERROR_LENGTH = 500;

/** 作る・作り直す依頼を受けられる状態。作成中の書類は二重に作らないため受けない */
const REQUESTABLE_STATUSES: readonly DocumentMaskingStatus[] = ["pending", "succeeded", "failed"];

/**
 * 一括の作り直しの対象になる状態（#2254）。作成済みと失敗だけ。
 * 未作成（pending）は作られる順番を既に待っているので含めず、作成中は二重に作らないため含めない
 */
const BULK_REGENERATION_STATUSES: readonly DocumentMaskingStatus[] = ["succeeded", "failed"];

/** 公開に使える版の状態。作り直しの依頼中・失敗した書類は、前の版が残っていても使わない */
const PUBLISHABLE_STATUS: DocumentMaskingStatus = "succeeded";

/** 途中で止まって作り直している書類に残す印（画面には出さない） */
const STALLED_RETRY_NOTE = "前回の作成が途中で止まったため、作り直しています";
/** 作り直しても止まった書類の失敗理由 */
const STALLED_FAILURE = "作成が途中で止まりました。ページ数を減らすなどしてから作り直してください";

/** 全帳簿の書類の、公開用の版の状態ごとの件数 */
export type DocumentMaskingStatusCounts = Record<DocumentMaskingStatus, number>;

/** 一括の作り直しの画面に出す件数（#2254） */
export interface DocumentMaskingRegenerationProgress {
  /** いま一括で作り直すと対象になる書類の数（作成済み・失敗） */
  targetCount: number;
  /** 作り直し・作成が終わっていない書類の数（未作成・作成中） */
  remainingCount: number;
  /** 失敗した書類の数 */
  failedCount: number;
}

/** 途中で止まった書類の行き先と、書類に残す理由（作り直し待ちなら印） */
export interface StalledMaskingDestination {
  status: Extract<DocumentMaskingStatus, "pending" | "failed">;
  error: string;
}

export const DocumentMaskingPolicy = {
  /** 新たに着手してよい件数。running が上限に達していれば 0 */
  claimableCount(runningCount: number): number {
    return Math.max(0, MASKING_MAX_RUNNING - runningCount);
  },

  /** この時刻より前に始まった running の書類は失効とみなす（関数が落ちたと判断する） */
  staleBefore(now: Date): Date {
    return new Date(now.getTime() - MASKING_STALE_MS);
  },

  /** 作る・作り直す依頼を受けられる状態の一覧（依頼を記録するときの条件に使う） */
  requestableStatuses: REQUESTABLE_STATUSES,

  /** 作る・作り直す依頼を受けられるか。作成中の書類は二重に作らないため受けない */
  canRequest(status: DocumentMaskingStatus): boolean {
    return REQUESTABLE_STATUSES.includes(status);
  },

  /** 作る・作り直す依頼を受けられるか確かめ、受けられなければ却下理由を返す */
  validateRequest(status: DocumentMaskingStatus): ResearchFundResult<undefined> {
    if (DocumentMaskingPolicy.canRequest(status)) return { status: "valid", value: undefined };
    return invalidResearchFundResult(
      "documentId",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      "公開用の版を作成中です。終わってから作り直してください",
    );
  },

  /**
   * 途中で止まった（失効した）書類の行き先。error は止まった時点で書類に残っている理由。
   * 初めて止まったもの（印が無い）は印を付けて作り直し待ちに戻し、作り直しても止まったもの
   * （印が残っている）は失敗にする（同じ書類で処理を際限なく繰り返さない）
   */
  stalledDestination(error: string | null): StalledMaskingDestination {
    if (error === null) return { status: "pending", error: STALLED_RETRY_NOTE };
    return { status: "failed", error: STALLED_FAILURE };
  },

  /** 画面に出す失敗理由。pending / running の理由は作り直しの印なので、失敗のときだけ出す */
  visibleError(status: DocumentMaskingStatus, error: string | null): string | null {
    return status === "failed" ? error : null;
  },

  /** 一括の作り直しの対象になる状態の一覧（対象を pending に戻すときの条件に使う） */
  bulkRegenerationStatuses: BULK_REGENERATION_STATUSES,

  /** 状態ごとの件数から、一括の作り直しの対象・残り・失敗の件数を求める */
  regenerationProgress(counts: DocumentMaskingStatusCounts): DocumentMaskingRegenerationProgress {
    return {
      targetCount: BULK_REGENERATION_STATUSES.reduce((sum, status) => sum + counts[status], 0),
      remainingCount: counts.pending + counts.running,
      failedCount: counts.failed,
    };
  },

  /** 公開に使える版の状態（公開を記録するときの条件に使う） */
  publishableStatus: PUBLISHABLE_STATUS,

  /** 公開に使える版があるか。作成済みで、版のファイルがあるものだけ */
  isPublishable(status: DocumentMaskingStatus, hasMaskedVersion: boolean): boolean {
    return status === PUBLISHABLE_STATUS && hasMaskedVersion;
  },

  /**
   * 作り直しに付ける追加の指示を検証する。前後の空白は落とし、空（未入力）なら指示なしの null にする
   */
  validateInstruction(value: string | null | undefined): ResearchFundResult<string | null> {
    const instruction = value?.trim() ?? "";
    if (instruction.length === 0) return { status: "valid", value: null };
    if (instruction.length > MASKING_INSTRUCTION_MAX_LENGTH)
      return invalidResearchFundResult(
        "instruction",
        RF_ERROR_CODES.INVALID_MASKING_INSTRUCTION,
        `追加の指示は${MASKING_INSTRUCTION_MAX_LENGTH}文字以内で入力してください`,
      );
    return { status: "valid", value: instruction };
  },

  /** 失敗理由を保存できる長さにする */
  errorMessage(message: string): string {
    return (message.trim() || "公開用の版の作成に失敗しました").slice(0, MAX_ERROR_LENGTH);
  },

  /** ページ数の上限を超えて黒塗りできない理由。上限以内なら null */
  pageLimitRejection(pageCount: number): string | null {
    if (pageCount <= MAX_MASKING_PAGES) return null;
    return `${pageCount}ページあり、黒塗りできるページ数の上限（${MAX_MASKING_PAGES}ページ）を超えています`;
  },
};
