import "server-only";
import { isBigIntId } from "@/server/contexts/research-fund/domain/models/entity-id";
import {
  PayeeError,
  payeeDeletionRejection,
} from "@/server/contexts/research-fund/domain/models/payee";
import type { PayeeRepository } from "@/server/contexts/research-fund/domain/repositories/payee-repository.interface";

export class DeletePayeeUsecase {
  constructor(private repository: PayeeRepository) {}
  async execute(politicianId: string, id: string) {
    if (!isBigIntId(politicianId)) throw new PayeeError("議員IDが不正です");
    if (!isBigIntId(id)) throw new PayeeError("支払先が見つかりません");
    const result = await this.repository.delete(politicianId, id);
    if (result.status === "not-found") throw new PayeeError("支払先が見つかりません");
    if (result.status === "published") {
      throw new PayeeError(payeeDeletionRejection(result) ?? "支払先を削除できません");
    }
    return { unlinkedCount: result.unlinkedCount };
  }
}
