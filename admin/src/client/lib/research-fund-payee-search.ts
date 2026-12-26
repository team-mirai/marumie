import type { Payee } from "@/server/contexts/research-fund/domain/models/payee";

function normalizeForSearch(value: string): string {
  return value.normalize("NFKC").toLowerCase();
}

export function filterPayees<
  T extends Pick<Payee, "name" | "address" | "invoiceRegistrationNumber">,
>(payees: readonly T[], query: string): T[] {
  const terms = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...payees];
  return payees.filter((payee) => {
    const fields = [payee.name, payee.address, payee.invoiceRegistrationNumber ?? ""].map(
      normalizeForSearch,
    );
    return terms.every((term) => fields.some((field) => field.includes(term)));
  });
}
