import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import type { PoliticianWithoutBook } from "@/server/contexts/shared/domain/models/admin-target-choice";
export interface IAdminTargetRepository {
  list(currentYear: number): Promise<AdminTarget[]>;
  listPoliticiansWithoutBook(): Promise<PoliticianWithoutBook[]>;
}
