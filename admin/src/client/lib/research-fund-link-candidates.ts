import type { LinkCandidate } from "@/server/contexts/research-fund/domain/models/expenditure-group";

export type LinkStateFilter = "all" | "unlinked" | "this-group";

export interface LinkCandidateFilter {
  state: LinkStateFilter;
  query: string;
  dateFrom: string;
  dateTo: string;
  amountMin: string;
  amountMax: string;
}

export const EMPTY_LINK_CANDIDATE_FILTER: LinkCandidateFilter = {
  state: "all",
  query: "",
  dateFrom: "",
  dateTo: "",
  amountMin: "",
  amountMax: "",
};

export function isTakenByOtherGroup(entry: LinkCandidate, groupId: string | null): boolean {
  return entry.groupId !== null && entry.groupId !== groupId;
}

function amountBound(value: string): number | null {
  const normalized = value.normalize("NFKC").replaceAll(",", "").trim();
  if (normalized === "") return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

function matchesQuery(entry: LinkCandidate, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === "") return true;
  return [entry.description, entry.payeeName, entry.accountLabel, entry.note, entry.memo].some(
    (text) => text?.toLowerCase().includes(needle),
  );
}

export function filterLinkCandidates(
  entries: readonly LinkCandidate[],
  filter: LinkCandidateFilter,
  groupId: string | null,
  selected: ReadonlySet<string>,
): LinkCandidate[] {
  const amountMin = amountBound(filter.amountMin);
  const amountMax = amountBound(filter.amountMax);
  return entries.filter(
    (entry) =>
      (filter.state !== "unlinked" || entry.groupId === null) &&
      (filter.state !== "this-group" ||
        selected.has(entry.id) ||
        (groupId !== null && entry.groupId === groupId)) &&
      (filter.dateFrom === "" || entry.entryDate >= filter.dateFrom) &&
      (filter.dateTo === "" || entry.entryDate <= filter.dateTo) &&
      (amountMin === null || entry.amount >= amountMin) &&
      (amountMax === null || entry.amount <= amountMax) &&
      matchesQuery(entry, filter.query),
  );
}
