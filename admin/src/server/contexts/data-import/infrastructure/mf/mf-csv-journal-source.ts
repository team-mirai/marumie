import type { JournalEntry } from "@/server/contexts/data-import/domain/models/journal-entry";
import type { IJournalSource } from "@/server/contexts/data-import/domain/repositories/journal-source.interface";
import { MfCsvLoader } from "@/server/contexts/data-import/infrastructure/mf/mf-csv-loader";
import { MfRecordConverter } from "@/server/contexts/data-import/infrastructure/mf/mf-record-converter";

/**
 * MFクラウド会計の仕訳帳 CSV を取り込み元とする実装。
 * CSV の行を読み（MfCsvLoader）、取り込み元に依存しない仕訳に変換する（MfRecordConverter）
 */
export class MfCsvJournalSource implements IJournalSource {
  constructor(
    private readonly loader: MfCsvLoader = new MfCsvLoader(),
    private readonly converter: MfRecordConverter = new MfRecordConverter(),
  ) {}

  async load(content: string): Promise<JournalEntry[]> {
    const records = await this.loader.load(content);
    return records.map((record) => this.converter.toJournalEntry(record));
  }
}
