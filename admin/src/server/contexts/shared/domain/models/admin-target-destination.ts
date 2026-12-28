import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";

type ResearchFundTarget = Extract<AdminTarget, { kind: "research-fund" }>;
type OrganizationTarget = Extract<AdminTarget, { kind: "political-organization" }>;

const RESEARCH_FUND_ROOTS = [
  "politicians",
  "research-fund-sync-export",
  "research-fund-sync-import",
];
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
  "sync-export",
  "sync-import",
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

function defaultScreenOf(target: AdminTarget): string {
  return target.kind === "research-fund"
    ? `/politicians/${target.politicianId}/books/${target.bookId}/entries`
    : "/transactions";
}

function sameResearchFundScreen(
  pathname: string,
  to: ResearchFundTarget,
  writable: boolean,
): string {
  const [root, politicianId, section, bookId, screen, item] = segmentsOf(pathname);
  if (root !== "politicians" || section === undefined) return pathname;
  if (section === "edit") return writable ? `/politicians/${to.politicianId}/edit` : "/politicians";
  const books = `/politicians/${to.politicianId}/books`;
  if (bookId === undefined || screen === undefined) return books;
  const list = `${books}/${to.bookId}/${screen}`;
  const sharedAcrossBooks = screen === "payees" && politicianId === to.politicianId;
  return item === "new" || (item !== undefined && sharedAcrossBooks) ? `${list}/${item}` : list;
}

function sameOrganizationScreen(pathname: string, to: OrganizationTarget): string {
  const [root, organizationId, section] = segmentsOf(pathname);
  if (root !== "political-organizations" || organizationId === undefined) return pathname;
  if (organizationId === "new") return pathname;
  const detail = `/political-organizations/${to.organizationId}`;
  return section === "report-profile" ? `${detail}/report-profile?year=${to.year}` : detail;
}

export function destinationAfterSwitch({
  pathname,
  from,
  to,
  writable,
}: {
  pathname: string;
  from: AdminTarget | null;
  to: AdminTarget;
  writable: boolean;
}): string {
  const screenKind = kindOfScreen(pathname);
  const kindBefore = from?.kind ?? screenKind;
  const showsOtherKind = screenKind !== null && screenKind !== to.kind;
  if (kindBefore !== to.kind || showsOtherKind) return defaultScreenOf(to);
  return to.kind === "research-fund"
    ? sameResearchFundScreen(pathname, to, writable)
    : sameOrganizationScreen(pathname, to);
}
