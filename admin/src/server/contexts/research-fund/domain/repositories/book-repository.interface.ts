import type { Book, BookMetadata } from "@/server/contexts/research-fund/domain/models/book";
import type { ResearchFundCategory, ResearchFundRow } from "@/shared/research-fund/aggregation";
export interface BookWithActivity {
  book: Book;
  draftCount: number;
  legalCategoryOverride: { allowed: boolean; count: number };
  rows: ResearchFundRow[];
  accounts: Record<string, ResearchFundCategory>;
}
export interface IBookRepository {
  list(politicianId: string): Promise<BookWithActivity[]>;
  create(politicianId: string, year: number): Promise<void>;
  update(politicianId: string, bookId: string, input: BookMetadata): Promise<void>;
  setLegalCategoryOverrideAllowed(
    politicianId: string,
    bookId: string,
    allowed: boolean,
  ): Promise<void>;
  legalCategoryOverrideCount(politicianId: string, bookId: string): Promise<number | null>;
}
