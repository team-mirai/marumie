import { type UserRole, UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";

export type AdminTarget = {
  key: string;
  name: string;
  year: number;
} & (
  | { kind: "political-organization"; organizationId: string }
  | { kind: "research-fund"; politicianId: string; bookId: string; draftCount: number }
);

export const AdminTargetKey = {
  organization(organizationId: string | number | bigint, year: number): string {
    return `org:${organizationId}:${year}`;
  },
  book(bookId: string | number | bigint): string {
    return `book:${bookId}`;
  },
  parseOrganization(key: string | undefined): { organizationId: string; year: number } | null {
    const match = /^org:([1-9]\d*):(\d{4})$/.exec(key ?? "");
    if (!match || Number(match[2]) < 1900) return null;
    return { organizationId: match[1], year: Number(match[2]) };
  },
};

export function selectableOrganizationYears(
  currentYear: number,
  dataYears: Iterable<number>,
): number[] {
  return [...new Set([currentYear, currentYear - 1, ...dataYears])].sort((a, b) => b - a);
}

export function withSavedOrganizationYear(
  targets: readonly AdminTarget[],
  key: string | undefined,
): AdminTarget[] {
  const saved = AdminTargetKey.parseOrganization(key);
  if (!saved || targets.some((t) => t.key === key)) return [...targets];
  const organization = targets.find(
    (t) => t.kind === "political-organization" && t.organizationId === saved.organizationId,
  );
  if (!organization) return [...targets];
  return [
    ...targets,
    {
      ...organization,
      key: AdminTargetKey.organization(saved.organizationId, saved.year),
      year: saved.year,
    },
  ];
}

export function targetDestination(target: AdminTarget): string {
  return target.kind === "research-fund"
    ? `/politicians/${target.politicianId}/books`
    : "/political-organizations";
}

export function isTargetAvailableFor(target: AdminTarget, roles: readonly UserRole[]): boolean {
  return UserRoleModel.canUse(
    roles,
    target.kind === "research-fund" ? ["research_fund"] : ["political_fund"],
  );
}

export function defaultTargetFor(
  targets: readonly AdminTarget[],
  assignedPoliticianIds: readonly string[],
): AdminTarget | null {
  if (assignedPoliticianIds.length !== 1) return null;
  const [politicianId] = assignedPoliticianIds;
  return targets.reduce<AdminTarget | null>(
    (latest, target) =>
      target.kind === "research-fund" &&
      target.politicianId === politicianId &&
      (latest === null || target.year > latest.year)
        ? target
        : latest,
    null,
  );
}

export type OrganizationTarget = {
  organizationId: string;
  name: string;
  year: number;
};

export function asOrganizationTarget(target: AdminTarget | null): OrganizationTarget | null {
  if (target?.kind !== "political-organization") return null;
  return { organizationId: target.organizationId, name: target.name, year: target.year };
}
