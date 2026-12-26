export type UserRole = "admin" | "political_fund" | "research_fund";

export const USER_ROLES: readonly UserRole[] = ["admin", "political_fund", "research_fund"];

export namespace UserRoleModel {
  export function canUse(roles: readonly UserRole[], allowed: readonly UserRole[]): boolean {
    if (isAdmin(roles)) return true;
    return allowed.some((role) => roles.includes(role));
  }

  export function isAdmin(roles: readonly UserRole[]): boolean {
    return roles.includes("admin");
  }

  export function canWriteResearchFund(
    roles: readonly UserRole[],
    assignedPoliticianIds: readonly string[],
    politicianId: string,
  ): boolean {
    if (isAdmin(roles)) return true;
    return roles.includes("research_fund") && assignedPoliticianIds.includes(politicianId);
  }

  export function canWritePoliticalFund(
    roles: readonly UserRole[],
    assignedPoliticalOrganizationIds: readonly string[],
    politicalOrganizationIds: readonly string[],
  ): boolean {
    if (isAdmin(roles)) return true;
    return (
      roles.includes("political_fund") &&
      politicalOrganizationIds.every((id) => assignedPoliticalOrganizationIds.includes(id))
    );
  }

  export function hasNoRole(roles: readonly UserRole[]): boolean {
    return roles.length === 0;
  }

  export function normalize(roles: readonly string[]): UserRole[] {
    const unknown = roles.filter((role) => !(USER_ROLES as readonly string[]).includes(role));
    if (unknown.length > 0) {
      throw new Error(`不明なロールです: ${unknown.join(", ")}`);
    }
    return USER_ROLES.filter((role) => roles.includes(role));
  }
}
