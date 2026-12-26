import type {
  NormalizedPoliticalOrganizationInput,
  PoliticalOrganization,
} from "@/shared/models/political-organization";

export interface IPoliticalOrganizationRepository {
  findAll(): Promise<PoliticalOrganization[]>;
  findById(id: bigint): Promise<PoliticalOrganization | null>;
  create(data: NormalizedPoliticalOrganizationInput): Promise<PoliticalOrganization>;
  update(id: bigint, data: NormalizedPoliticalOrganizationInput): Promise<PoliticalOrganization>;
  setPhotoPath(id: bigint, photoPath: string | null): Promise<void>;
  delete(id: bigint): Promise<void>;
  countTransactions(id: bigint): Promise<number>;
}
