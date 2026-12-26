import type { ReceiptIssuer } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import {
  normalizePayeeName,
  PAYEE_NAME_MAX_LENGTH,
  type PayeeLinkSource,
} from "@/server/contexts/research-fund/domain/models/payee";

export interface PayeeAliasName {
  name: string;
  normalizedName: string;
}

export interface PayeeAlias {
  id: string;
  name: string;
  source: PayeeLinkSource;
  document: { id: string; originalFilename: string } | null;
  createdAt: string;
  sharedWith: { id: string; name: string }[];
}

export function payeeAliasFromIssuer(issuer: ReceiptIssuer | null): PayeeAliasName | null {
  return payeeAliasFromName(issuer?.name ?? "");
}

export function payeeAliasFromName(rawName: string): PayeeAliasName | null {
  const name = rawName.trim();
  if (name.length === 0 || name.length > PAYEE_NAME_MAX_LENGTH) return null;
  const normalizedName = normalizePayeeName(name);
  if (normalizedName.length === 0 || normalizedName.length > PAYEE_NAME_MAX_LENGTH) return null;
  return { name, normalizedName };
}
