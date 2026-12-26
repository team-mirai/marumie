import type { ResearchFundMonthView } from "@/server/contexts/research-fund/domain/models/research-fund-page";

interface DataNoteSource {
  dataNote: string | null;
  monthly: readonly ResearchFundMonthView[];
}

export function buildResearchFundDataNote(data: DataNoteSource): string {
  if (data.dataNote) return data.dataNote;
  const firstGranted = data.monthly.find((month) => month.granted > 0);
  const since = firstGranted ? `${monthLabel(firstGranted.month)}の当選以降、` : "";
  return `${since}仕訳が完了した支出を掲載しています。費目は使途等報告書で定められた法律上の区分に加えて、チームみらい独自の詳細区分で表示することができます。所属議員の調研費を随時公開しています。`;
}

function monthLabel(month: string): string {
  const [year, monthNumber] = month.split("-");
  return `${Number(year)}年${Number(monthNumber)}月`;
}
