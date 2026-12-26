import type { GrantWrite } from "@/server/contexts/research-fund/domain/models/grant-registration";
import type { RegisteredGrant } from "@/server/contexts/research-fund/domain/models/grant-schedule";
import type { ResearchFundAccount } from "@/server/contexts/research-fund/domain/models/journal-posting";

export interface GrantBook {
  financialYear: number;
  termStart: string;
}

export interface GrantRepository {
  book(bookId: string): Promise<GrantBook | null>;
  registeredGrants(bookId: string): Promise<RegisteredGrant[]>;
  accounts(): Promise<ResearchFundAccount[]>;
  create(bookId: string, month: string, input: GrantWrite, userId: string): Promise<string>;
}
