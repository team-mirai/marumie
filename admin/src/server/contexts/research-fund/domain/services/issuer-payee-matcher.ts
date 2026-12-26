import type { ReceiptIssuer } from "@/server/contexts/research-fund/domain/models/extracted-receipt";
import {
  invoiceRegistrationNumbersConflict,
  newPayeeFromIssuer,
  normalizeInvoiceRegistrationNumber,
  normalizePayeeName,
  type Payee,
  type PayeeInput,
} from "@/server/contexts/research-fund/domain/models/payee";

type MatchablePayee = Pick<Payee, "name" | "invoiceRegistrationNumber"> & {
  aliases: readonly string[];
};

export function matchPayeeByIssuer<T extends MatchablePayee>(
  issuer: ReceiptIssuer | null,
  payees: readonly T[],
): T | null {
  if (issuer === null) return null;
  const invoice =
    normalizeInvoiceRegistrationNumber(issuer.invoice_registration_number ?? "") ?? null;
  if (invoice !== null) {
    const byInvoice = payees.filter((payee) => payee.invoiceRegistrationNumber === invoice);
    if (byInvoice.length > 0) return onlyOne(byInvoice);
  }
  const name = normalizePayeeName(issuer.name ?? "");
  if (name.length === 0) return null;
  if (payees.filter((payee) => payee.aliases.includes(name)).length > 1) return null;
  const byName = payees.filter(
    (payee) =>
      matchesName(payee, name) &&
      !invoiceRegistrationNumbersConflict(invoice, payee.invoiceRegistrationNumber),
  );
  return onlyOne(byName);
}

export function payeeToRegisterForIssuer(
  issuer: ReceiptIssuer | null,
  payees: readonly MatchablePayee[],
): PayeeInput | null {
  const input = newPayeeFromIssuer(issuer);
  if (input === null) return null;
  const name = normalizePayeeName(input.name);
  const similar = payees.some(
    (payee) =>
      matchesName(payee, name) ||
      (input.invoiceRegistrationNumber !== null &&
        payee.invoiceRegistrationNumber === input.invoiceRegistrationNumber),
  );
  return similar ? null : input;
}

function matchesName(payee: MatchablePayee, normalizedName: string): boolean {
  return (
    normalizePayeeName(payee.name) === normalizedName || payee.aliases.includes(normalizedName)
  );
}

function onlyOne<T>(candidates: readonly T[]): T | null {
  return candidates.length === 1 ? candidates[0] : null;
}
