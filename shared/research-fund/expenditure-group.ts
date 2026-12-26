export interface LinkedEntry {
  readonly entryDate: string;
  readonly amount: number;
}

export interface LinkedEntrySummary {
  amount: number;
  count: number;
  period: { start: string; end: string } | null;
}

export function aggregateLinkedEntries(entries: readonly LinkedEntry[]): LinkedEntrySummary {
  const dates = entries.map((entry) => entry.entryDate).sort();
  return {
    amount: entries.reduce((total, entry) => total + entry.amount, 0),
    count: entries.length,
    period: dates.length === 0 ? null : { start: dates[0], end: dates[dates.length - 1] },
  };
}
