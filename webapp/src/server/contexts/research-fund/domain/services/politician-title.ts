import { POLITICIAN_HOUSE_LABELS, type PoliticianHouse } from "@/shared/models/politician";

export function buildPoliticianTitle({
  house,
  constituency,
}: {
  house: PoliticianHouse | null;
  constituency: string | null;
}): string | null {
  const parts = [
    house ? `${POLITICIAN_HOUSE_LABELS[house]}議員` : null,
    constituency?.trim(),
  ].filter((part): part is string => !!part);
  return parts.length > 0 ? parts.join("・") : null;
}
