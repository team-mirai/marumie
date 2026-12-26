const kanaCollator = new Intl.Collator("ja");

interface KanaOrderable {
  name: string;
  nameKana: string | null;
}

export function sortPoliticiansByKana<T extends KanaOrderable>(politicians: readonly T[]): T[] {
  return [...politicians].sort((a, b) => {
    const aKana = a.nameKana?.trim() || null;
    const bKana = b.nameKana?.trim() || null;
    if (aKana && bKana) return kanaCollator.compare(aKana, bKana);
    if (aKana) return -1;
    if (bKana) return 1;
    return kanaCollator.compare(a.name, b.name);
  });
}
