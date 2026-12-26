import "server-only";

import type { IOrganizationPhotoStorage } from "@/server/contexts/public-finance/domain/repositories/organization-photo-storage.interface";
import type { IPoliticalOrganizationRepository } from "@/server/contexts/public-finance/domain/repositories/political-organization-repository.interface";

const SIGNED_URL_EXPIRES_IN = 60;

export class GetOrganizationPhotoUrlUsecase {
  constructor(
    private politicalOrganizationRepository: IPoliticalOrganizationRepository,
    private storage: IOrganizationPhotoStorage,
  ) {}

  async execute(slug: string): Promise<string | null> {
    const organization = await this.politicalOrganizationRepository.findBySlug(slug);
    if (!organization?.photoPath) return null;
    return await this.storage.createSignedUrl(organization.photoPath, SIGNED_URL_EXPIRES_IN);
  }
}
