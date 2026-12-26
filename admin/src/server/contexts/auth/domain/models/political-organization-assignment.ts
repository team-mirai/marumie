import { normalizeAssignmentIds } from "@/server/contexts/auth/domain/models/assignment-ids";

export namespace PoliticalOrganizationAssignmentModel {
  export function normalize(politicalOrganizationIds: readonly string[]): string[] {
    return normalizeAssignmentIds(politicalOrganizationIds, "政治団体");
  }
}
