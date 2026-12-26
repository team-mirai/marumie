import "server-only";
import type {
  Politician,
  PoliticianInput,
  PoliticianProfileInput,
  PoliticianResearchFundPublicationChange,
} from "@/shared/models/politician";

export interface IPoliticianRepository {
  findAll(): Promise<Politician[]>;
  findById(id: string): Promise<Politician | null>;
  save(id: string | null, input: PoliticianInput): Promise<void>;
  saveProfile(id: string, profile: PoliticianProfileInput): Promise<void>;
  setResearchFundPublic(id: string, change: PoliticianResearchFundPublicationChange): Promise<void>;
  setResearchFundComingSoonNote(id: string, note: string | null): Promise<void>;
  setPhotoPath(id: string, photoPath: string | null): Promise<void>;
  delete(id: string): Promise<void>;
}
