interface ResearchFundDetails {
  dataNote: string | null;
}

export function parseResearchFundDetails(details: unknown): ResearchFundDetails {
  if (typeof details !== "object" || details === null || Array.isArray(details))
    return { dataNote: null };
  const dataNote = (details as Record<string, unknown>).dataNote;
  return { dataNote: typeof dataNote === "string" && dataNote.trim() ? dataNote : null };
}
