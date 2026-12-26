import type { ImportedTransaction } from "@/server/contexts/data-import/domain/models/imported-transaction";

/**
 * プレビューの行。取り込んだ取引に、取り込みの判定（新規・更新・変更なし・無効・削除）と却下理由、
 * 対応する既存の取引を添えたもの。画面とサーバーアクションのやり取りにも使う。
 * 年度・既存の取引の見分け方・ハッシュ・保存用の値への変換など取引そのもののルールは ImportedTransaction が持つ
 */
export interface PreviewTransaction extends ImportedTransaction {
  status: "insert" | "update" | "invalid" | "skip" | "delete";
  errors: string[];
  existingTransactionId?: string;
}

/**
 * プレビューの行の取り込みの判定に関するルール
 */
export const PreviewTransaction = {
  /**
   * 保存してよい行か。新規・更新と判定され、取引種別が決まっている行だけを保存する
   */
  isSaveable: (tx: PreviewTransaction): boolean =>
    (tx.status === "insert" || tx.status === "update") && tx.transaction_type !== null,

  /**
   * 削除してよい行か。タグが外されたと判定され、削除する既存の取引が特定できている行だけを削除する
   */
  isDeletable: (tx: PreviewTransaction): boolean =>
    tx.status === "delete" && Boolean(tx.existingTransactionId),
} as const;
