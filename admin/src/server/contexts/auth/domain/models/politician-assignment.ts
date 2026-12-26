import { normalizeAssignmentIds } from "@/server/contexts/auth/domain/models/assignment-ids";

export namespace PoliticianAssignmentModel {
  export function normalize(politicianIds: readonly string[]): string[] {
    return normalizeAssignmentIds(politicianIds, "議員");
  }
}
