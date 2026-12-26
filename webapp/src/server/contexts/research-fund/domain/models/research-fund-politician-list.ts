import type { ResearchFundPoliticianProfileView } from "@/server/contexts/research-fund/domain/models/research-fund-page";
import type { PoliticianHouse } from "@/shared/models/politician";

export interface ResearchFundPoliticianEntry {
  slug: string;
  name: string;
  nameKana: string | null;
  statusLabel: string;
  hasPhoto: boolean;
}

export interface ResearchFundPoliticianCard {
  slug: string;
  name: string;
  title: string | null;
  hasPhoto: boolean;
  comingSoon: boolean;
}

export interface ResearchFundPoliticianSource {
  slug: string;
  name: string;
  nameKana: string | null;
  house: PoliticianHouse | null;
  constituency: string | null;
  hasPhoto: boolean;
  publishedMonths: string[];
  publishedThrough: string | null;
}

export interface ResearchFundComingSoonPolitician {
  slug: string;
  name: string;
  nameKana: string | null;
  hasPhoto: boolean;
  note: string | null;
}

export interface ResearchFundComingSoonPage {
  politician: ResearchFundPoliticianProfileView;
  note: string | null;
  dataNote: string;
}
