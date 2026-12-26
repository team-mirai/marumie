import "server-only";
import { isBigIntId } from "@/server/contexts/research-fund/domain/models/entity-id";
import { PayeeError } from "@/server/contexts/research-fund/domain/models/payee";
import type { PayeeRepository } from "@/server/contexts/research-fund/domain/repositories/payee-repository.interface";

export class MergePayeesUsecase {
  constructor(private repository: PayeeRepository) {}
  async execute(politicianId: string, targetId: string, sourceId: string) {
    if (!isBigIntId(politicianId)) throw new PayeeError("議員IDが不正です");
    if (!isBigIntId(targetId) || !isBigIntId(sourceId))
      throw new PayeeError("支払先が見つかりません");
    const result = await this.repository.merge(politicianId, targetId, sourceId);
    if (result.status === "not-found") throw new PayeeError("支払先が見つかりません");
    if (result.status === "rejected") throw new PayeeError(result.reason);
    return { movedEntryCount: result.movedEntryCount };
  }
}
