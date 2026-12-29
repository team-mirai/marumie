import { isSerialId } from "@/server/contexts/research-fund/domain/models/entity-id";
import { JournalEntry } from "@/server/contexts/research-fund/domain/models/journal-entry";
import type { MaskingReviewState } from "@/server/contexts/research-fund/domain/models/masking-review";
import type { ResearchFundCategory, ResearchFundRow } from "@/shared/research-fund/aggregation";

export interface PublicationReceipt {
  documentId: string;
  state: MaskingReviewState;
}

export interface PublishCandidate extends ResearchFundRow {
  id: string;
  description: string;
  receipt: PublicationReceipt | null;
}

interface UnconfirmedReceipts {
  count: number;
  entryIds: string[];
}

interface UnconfirmedReceiptsNotice {
  headline: string;
  detail: string;
}

export interface PublicationSnapshot {
  published: ResearchFundRow[];
  candidates: PublishCandidate[];
  accounts: Record<string, ResearchFundCategory>;
  publishedThrough: string | null;
}

export interface PublishableEntry extends JournalEntry {
  id: string;
  entryDate: string;
  description: string;
  rowCount: number;
}

export class PublicationError extends Error {}

function monthEnd(date: string): string {
  const [year, month] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))];
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

export const Publication = {
  selectionRejection(ids: readonly string[]): string | null {
    if (ids.length === 0) return "公開する仕訳を選んでください";
    if (ids.some((id) => !isSerialId(id))) return "仕訳IDが不正です";
    return null;
  },

  entryRejection(entry: PublishableEntry): string | null {
    if (JournalEntry.transition(entry, "published").status === "invalid")
      return "確認済の仕訳だけを公開できます。下書きは先に確認済にしてください";
    if (!Publication.isPublishable(entry.rowCount))
      return "この画面で公開できない仕訳が含まれています。画面を再読み込みしてください";
    return null;
  },

  unconfirmedReceipts(
    entries: readonly { id: string; receipt: PublicationReceipt | null }[],
  ): UnconfirmedReceipts {
    const unconfirmed = entries.filter(
      (entry) => entry.receipt !== null && entry.receipt.state !== "confirmed",
    );
    return {
      count: new Set(unconfirmed.map((entry) => entry.receipt?.documentId)).size,
      entryIds: unconfirmed.map((entry) => entry.id),
    };
  },

  unconfirmedReceiptsNotice(count: number): UnconfirmedReceiptsNotice | null {
    if (count === 0) return null;
    return {
      headline: `確認済みでない公開領収書が ${count} 枚あります。`,
      detail: "公開しても、確認が終わるまで領収書は「準備中」と表示されます。",
    };
  },

  isPublishable(rowCount: number): boolean {
    return rowCount === 1;
  },

  advancePublishedThrough(current: string | null, dates: readonly string[]): string | null {
    if (dates.length === 0) return current;
    const latest = monthEnd(dates.reduce((a, b) => (a > b ? a : b)));
    return current && current > latest ? current : latest;
  },

  retreatPublishedThrough(current: string | null, latestPublished: string | null): string | null {
    if (latestPublished === null || current === null) return null;
    const limit = monthEnd(latestPublished);
    return current < limit ? current : limit;
  },
};
