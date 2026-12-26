import {
  invoiceRegistrationNumbersConflict,
  type Payee,
} from "@/server/contexts/research-fund/domain/models/payee";
import {
  payeeAliasFromName,
  type PayeeAliasName,
} from "@/server/contexts/research-fund/domain/models/payee-alias";

export interface PayeeMergeCandidate extends Payee {
  entryCount: number;
  aliases: PayeeAliasName[];
}

export type PayeeMergeResult =
  | { status: "merged"; movedEntryCount: number }
  | { status: "not-found" }
  | { status: "rejected"; reason: string };

export function payeeMergeRejection(
  target: Pick<Payee, "id" | "politicianId" | "invoiceRegistrationNumber">,
  source: Pick<Payee, "id" | "politicianId" | "invoiceRegistrationNumber"> | null,
): string | null {
  if (source === null || source.politicianId !== target.politicianId)
    return "統合する支払先が見つかりません";
  if (source.id === target.id) return "同じ支払先どうしは統合できません";
  if (
    invoiceRegistrationNumbersConflict(
      target.invoiceRegistrationNumber,
      source.invoiceRegistrationNumber,
    )
  )
    return `インボイス登録番号が食い違うため統合できません（統合先: ${target.invoiceRegistrationNumber}、統合元: ${source.invoiceRegistrationNumber}）。別の相手でないか確かめ、同じ相手なら番号を直してから統合してください`;
  return null;
}

export function payeeMergeAddedAliases(
  source: { name: string; aliases: readonly PayeeAliasName[] },
  targetAliases: readonly PayeeAliasName[],
): PayeeAliasName[] {
  const seen = new Set(targetAliases.map((alias) => alias.normalizedName));
  const sourceName = payeeAliasFromName(source.name);
  return [...source.aliases, ...(sourceName ? [sourceName] : [])].filter((alias) => {
    if (seen.has(alias.normalizedName)) return false;
    seen.add(alias.normalizedName);
    return true;
  });
}
