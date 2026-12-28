import { type UserRole, UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";

export type PoliticianWithoutBook = { politicianId: string; name: string };

export type AdminTargetAssignments = {
  politicianIds: readonly string[];
  politicalOrganizationIds: readonly string[];
};

export type AdminTargetChoice = {
  id: string;
  kind: AdminTarget["kind"];
  name: string;
  writable: boolean;
  years: { year: number; key: string }[];
  pick:
    | { type: "select"; key: string }
    | { type: "create-book"; politicianId: string; href: string };
};

export type AdminTargetChoiceGroup = { title: string; choices: AdminTargetChoice[] };

function ownerIdOf(target: AdminTarget): string {
  return target.kind === "research-fund" ? target.politicianId : target.organizationId;
}

function isWritable(
  kind: AdminTarget["kind"],
  ownerId: string,
  roles: readonly UserRole[],
  assignments: AdminTargetAssignments,
): boolean {
  return kind === "research-fund"
    ? UserRoleModel.canWriteResearchFund(roles, assignments.politicianIds, ownerId)
    : UserRoleModel.canWritePoliticalFund(roles, assignments.politicalOrganizationIds, [ownerId]);
}

export function buildAdminTargetChoices({
  targets,
  politiciansWithoutBook,
  currentYear,
  roles,
  assignments,
}: {
  targets: readonly AdminTarget[];
  politiciansWithoutBook: readonly PoliticianWithoutBook[];
  currentYear: number | null;
  roles: readonly UserRole[];
  assignments: AdminTargetAssignments;
}): AdminTargetChoice[] {
  const targetsByOwner = new Map<string, AdminTarget[]>();
  for (const target of targets) {
    const id = `${target.kind}:${ownerIdOf(target)}`;
    targetsByOwner.set(id, [...(targetsByOwner.get(id) ?? []), target]);
  }
  const selectable = [...targetsByOwner].map(([id, owned]): AdminTargetChoice => {
    const years = owned
      .map(({ year, key }) => ({ year, key }))
      .sort((left, right) => right.year - left.year);
    const { key } = years.find(({ year }) => year === currentYear) ?? years[0];
    const [{ kind, name }] = owned;
    return {
      id,
      kind,
      name,
      writable: isWritable(kind, ownerIdOf(owned[0]), roles, assignments),
      years,
      pick: { type: "select", key },
    };
  });
  const withoutBook = politiciansWithoutBook
    .filter(({ politicianId }) => !targetsByOwner.has(`research-fund:${politicianId}`))
    .map(
      ({ politicianId, name }): AdminTargetChoice => ({
        id: `research-fund:${politicianId}`,
        kind: "research-fund",
        name,
        writable: isWritable("research-fund", politicianId, roles, assignments),
        years: [],
        pick: { type: "create-book", politicianId, href: `/politicians/${politicianId}/books` },
      }),
    );
  return [...selectable, ...withoutBook];
}

export function groupAdminTargetChoices(
  choices: readonly AdminTargetChoice[],
  roles: readonly UserRole[],
): AdminTargetChoiceGroup[] {
  const researchFund = choices.filter((choice) => choice.kind === "research-fund");
  const politicalFund = choices.filter((choice) => choice.kind === "political-organization");
  const groups = UserRoleModel.isAdmin(roles)
    ? [
        { title: "議員室（調査研究費）", choices: researchFund },
        { title: "政治団体（政治資金）", choices: politicalFund },
      ]
    : [
        {
          title: "担当",
          choices: [...researchFund, ...politicalFund].filter((choice) => choice.writable),
        },
        {
          title: "ほかの議員室（閲覧のみ）",
          choices: researchFund.filter((choice) => !choice.writable),
        },
        {
          title: "ほかの政治団体（閲覧のみ）",
          choices: politicalFund.filter((choice) => !choice.writable),
        },
      ];
  return groups.filter((group) => group.choices.length > 0);
}

export function findChoiceOf(
  choices: readonly AdminTargetChoice[],
  target: AdminTarget | null,
): AdminTargetChoice | null {
  if (target === null) return null;
  return choices.find((choice) => choice.years.some(({ key }) => key === target.key)) ?? null;
}

export function findChoiceWithoutBookAt(
  choices: readonly AdminTargetChoice[],
  pathname: string,
): AdminTargetChoice | null {
  const [root, politicianId] = pathname.split("/").filter(Boolean);
  if (root !== "politicians") return null;
  return (
    choices.find(({ pick }) => pick.type === "create-book" && pick.politicianId === politicianId) ??
    null
  );
}
