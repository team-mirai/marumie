import type {
  PublicationSnapshot,
  PublishableEntry,
} from "@/server/contexts/research-fund/domain/models/publication";

export interface PublicationRepository {
  snapshot(bookId: string): Promise<PublicationSnapshot | null>;
  pending(
    bookId: string,
    ids: readonly string[],
  ): Promise<{ entries: PublishableEntry[]; publishedThrough: string | null } | null>;
  publish(bookId: string, ids: readonly string[], publishedThrough: string | null): Promise<void>;
}
