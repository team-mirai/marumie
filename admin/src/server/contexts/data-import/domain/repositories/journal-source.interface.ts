import type { JournalEntry } from "@/server/contexts/data-import/domain/models/journal-entry";

/**
 * 仕訳の取り込み元のポート（実装は Infrastructure 層に取り込み元ごとに置く）。
 * 取り込み元に固有の形式を読み、取り込み元に依存しない仕訳にして返す。
 * 取り込み元の形式として読めないときは ImportFormatError を投げる
 */
export interface IJournalSource {
  load(content: string): Promise<JournalEntry[]>;
}
