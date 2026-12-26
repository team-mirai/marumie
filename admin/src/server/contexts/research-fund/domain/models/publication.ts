import {
  DocumentMaskingPolicy,
  type DocumentMaskingStatus,
} from "@/server/contexts/research-fund/domain/models/document-masking";
import { isSerialId } from "@/server/contexts/research-fund/domain/models/entity-id";
import { JournalEntry } from "@/server/contexts/research-fund/domain/models/journal-entry";
import type { ResearchFundCategory, ResearchFundRow } from "@/shared/research-fund/aggregation";

export interface PublicationDocument {
  maskingStatus: DocumentMaskingStatus;
  hasMaskedVersion: boolean;
}

export interface PublishCandidate extends ResearchFundRow {
  id: string;
  description: string;
  document: PublicationDocument | null;
  documentRejection: string | null;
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
  document: PublicationDocument | null;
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
    return Publication.documentRejection(entry.document);
  },

  documentRejection(document: PublicationDocument | null): string | null {
    if (document === null) return null;
    if (DocumentMaskingPolicy.isPublishable(document.maskingStatus, document.hasMaskedVersion))
      return null;
    switch (document.maskingStatus) {
      case "running":
        return "書類の公開用の版を作成中です。できあがるまで公開できません";
      case "failed":
        return "書類の公開用の版の作成に失敗しています。仕訳の詳細から作り直してください";
      case "succeeded":
        return "書類の公開用の版のファイルが見つかりません。仕訳の詳細から作り直してください";
      default:
        return "書類の公開用の版がまだ作られていません。帳簿の画面を開いたままにすると順に作られます";
    }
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
