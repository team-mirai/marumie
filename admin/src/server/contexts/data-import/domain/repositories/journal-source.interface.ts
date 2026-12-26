import type { JournalEntry } from "@/server/contexts/data-import/domain/models/journal-entry";

export interface IJournalSource {
  load(content: string): Promise<JournalEntry[]>;
}
