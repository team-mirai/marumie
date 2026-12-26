import "server-only";
import { Politician } from "@/shared/models/politician";
import type { IPoliticianRepository } from "@/server/contexts/shared/domain/repositories/politician-repository.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";
import { invalidateWebappCache } from "@/server/contexts/shared/application/services/invalidate-webapp-cache";

export class SetPoliticianResearchFundComingSoonUsecase {
  constructor(
    private repository: IPoliticianRepository,
    private cacheInvalidator: ICacheInvalidator,
  ) {}

  async execute(id: string, note: string | null) {
    const politician = Politician.isValidId(id) ? await this.repository.findById(id) : null;
    if (!politician) throw new Error("議員が見つかりません");
    const result = Politician.setResearchFundComingSoonNote(politician, note);
    if (result.status === "invalid") throw new Error(result.errors[0].message);
    await this.repository.setResearchFundComingSoonNote(id, result.value);
    return { cacheWarning: await invalidateWebappCache(this.cacheInvalidator) };
  }
}
