import "server-only";
import { isBigIntId } from "@/server/contexts/research-fund/domain/models/entity-id";
import type { PayeeRepository } from "@/server/contexts/research-fund/domain/repositories/payee-repository.interface";

export class GetPayeeDetailUsecase {
  constructor(private repository: PayeeRepository) {}
  async execute(politicianId: string, bookId: string, id: string) {
    if (!isBigIntId(politicianId) || !isBigIntId(bookId) || !isBigIntId(id)) return null;
    const payee = await this.repository.find(politicianId, id);
    if (!payee) return null;
    const entries = await this.repository.listJournalEntries(politicianId, id, bookId);
    const aliases = await this.repository.listAliases(politicianId, id);
    const deletion = await this.repository.deletionImpact(politicianId, id);
    if (!deletion) return null;
    const mergeCandidates = await this.repository.listMergeCandidates(politicianId, id);
    return { payee, entries, aliases, deletion, mergeCandidates };
  }
}
