import type { JournalEntry } from "@/server/contexts/data-import/domain/models/journal-entry";
import type { IJournalSource } from "@/server/contexts/data-import/domain/repositories/journal-source.interface";
import { MfCsvLoader } from "@/server/contexts/data-import/infrastructure/mf/mf-csv-loader";
import { MfRecordConverter } from "@/server/contexts/data-import/infrastructure/mf/mf-record-converter";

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
