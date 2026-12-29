import type { AdminTargetChoiceGroup } from "@/server/contexts/shared/domain/models/admin-target-choice";

function normalizeForSearch(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export function filterAdminTargetChoiceGroups(
  groups: readonly AdminTargetChoiceGroup[],
  query: string,
): AdminTargetChoiceGroup[] {
  const term = normalizeForSearch(query);
  return groups
    .map((group) => ({
      ...group,
      choices: group.choices.filter((choice) => normalizeForSearch(choice.name).includes(term)),
    }))
    .filter((group) => group.choices.length > 0);
}

export function adminTargetSearchLabel(groups: readonly AdminTargetChoiceGroup[]): string {
  const kinds = new Set(groups.flatMap(({ choices }) => choices.map(({ kind }) => kind)));
  const names = [
    ...(kinds.has("research-fund") ? ["議員室"] : []),
    ...(kinds.has("political-organization") ? ["政治団体"] : []),
  ];
  return `${names.join("・") || "対象"}を検索`;
}
