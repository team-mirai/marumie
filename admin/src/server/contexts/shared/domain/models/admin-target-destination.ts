import { type UserRole, UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import type { AdminTargetChoice } from "@/server/contexts/shared/domain/models/admin-target-choice";
import {
  isGlobalAdminScreen,
  POLITICIAN_LIST_SCREEN,
} from "@/server/contexts/shared/domain/models/global-admin-screen";

type ResearchFundTarget = Extract<AdminTarget, { kind: "research-fund" }>;
type OrganizationTarget = Extract<AdminTarget, { kind: "political-organization" }>;

const RESEARCH_FUND_ROOTS = ["politicians"];
const POLITICAL_FUND_ROOTS = [
  "political-organizations",
  "transactions",
  "bulk-delete-transactions",
  "upload-csv",
  "balance-snapshots",
  "counterparts",
  "donors",
  "assign",
  "import-donors",
  "export-report",
];

function segmentsOf(pathname: string): string[] {
  return pathname.split("/").filter(Boolean);
}

function kindOfScreen(pathname: string): AdminTarget["kind"] | null {
  const [root] = segmentsOf(pathname);
  if (RESEARCH_FUND_ROOTS.includes(root)) return "research-fund";
  if (POLITICAL_FUND_ROOTS.includes(root)) return "political-organization";
  return null;
}

export type BookScreen = "scan" | "entries";
export type TargetScreen = BookScreen | "settings";

export function bookScreenPath(
  { politicianId, bookId }: Pick<ResearchFundTarget, "politicianId" | "bookId">,
  screen: BookScreen,
): string {
  return `/politicians/${politicianId}/books/${bookId}/${screen}`;
}

function defaultScreenOf(target: AdminTarget): string {
  return target.kind === "research-fund" ? bookScreenPath(target, "entries") : "/transactions";
}

export function politicianSettingsScreen(politicianId: string): string {
  return `/politicians/${politicianId}/edit`;
}

export function settingsScreenOf(target: AdminTarget): string {
  return target.kind === "research-fund"
    ? politicianSettingsScreen(target.politicianId)
    : `/political-organizations/${target.organizationId}`;
}

export function landingScreenOf(
  roles: readonly UserRole[],
  currentTarget: AdminTarget | null,
): string | null {
  if (currentTarget !== null) return defaultScreenOf(currentTarget);
  return UserRoleModel.isAdmin(roles) ? POLITICIAN_LIST_SCREEN : null;
}

function canReturnTo(
  screen: string,
  choices: readonly AdminTargetChoice[],
  currentTarget: AdminTarget | null,
): boolean {
  const pathname = screen.split("?")[0];
  const kind = kindOfScreen(pathname);
  const [root, ownerId, , bookId] = segmentsOf(pathname);
  if (root !== "politicians" && root !== "political-organizations")
    return kind === null || kind === currentTarget?.kind;
  if (root === "politicians" && bookId !== undefined)
    return (
      currentTarget?.kind === "research-fund" &&
      currentTarget.politicianId === ownerId &&
      currentTarget.bookId === bookId
    );
  return choices.some((choice) => choice.kind === kind && choice.ownerId === ownerId);
}

export function ledgerScreenToReturnTo({
  lastScreen,
  choices,
  currentTarget,
}: {
  lastScreen: string | null;
  choices: readonly AdminTargetChoice[];
  currentTarget: AdminTarget | null;
}): string | null {
  if (lastScreen !== null && canReturnTo(lastScreen, choices, currentTarget)) return lastScreen;
  return currentTarget && defaultScreenOf(currentTarget);
}

function sameResearchFundScreen(pathname: string, to: ResearchFundTarget): string {
  const [root, politicianId, section, bookId, screen, item] = segmentsOf(pathname);
  if (root !== "politicians" || section === undefined) return pathname;
  if (section === "edit") return politicianSettingsScreen(to.politicianId);
  const books = `/politicians/${to.politicianId}/books`;
  if (bookId === undefined || screen === undefined) return books;
  const list = `${books}/${to.bookId}/${screen}`;
  const sharedAcrossBooks = screen === "payees" && politicianId === to.politicianId;
  return item === "new" || (item !== undefined && sharedAcrossBooks) ? `${list}/${item}` : list;
}

function sameOrganizationScreen(pathname: string, to: OrganizationTarget): string {
  const [root, organizationId, section] = segmentsOf(pathname);
  if (root !== "political-organizations" || organizationId === undefined) return pathname;
  const detail = `/political-organizations/${to.organizationId}`;
  return section === "report-profile" ? `${detail}/report-profile?year=${to.year}` : detail;
}

export function destinationAfterSwitch({
  pathname,
  from,
  to,
  open,
}: {
  pathname: string;
  from: AdminTarget | null;
  to: AdminTarget;
  open?: BookScreen;
}): string {
  if (open !== undefined && to.kind === "research-fund") return bookScreenPath(to, open);
  if (isGlobalAdminScreen(pathname)) return defaultScreenOf(to);
  const screenKind = kindOfScreen(pathname);
  const kindBefore = from?.kind ?? screenKind;
  const showsOtherKind = screenKind !== null && screenKind !== to.kind;
  if (kindBefore !== to.kind || showsOtherKind) return defaultScreenOf(to);
  return to.kind === "research-fund"
    ? sameResearchFundScreen(pathname, to)
    : sameOrganizationScreen(pathname, to);
}
