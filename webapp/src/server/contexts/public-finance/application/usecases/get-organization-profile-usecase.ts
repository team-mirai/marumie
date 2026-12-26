import "server-only";

import { OrganizationProfile } from "@/server/contexts/public-finance/domain/models/organization-profile";
import type { IPoliticalOrganizationRepository } from "@/server/contexts/public-finance/domain/repositories/political-organization-repository.interface";

export class GetOrganizationProfileUsecase {
  constructor(private politicalOrganizationRepository: IPoliticalOrganizationRepository) {}

  async execute(slug: string): Promise<OrganizationProfile | null> {
    const organization = await this.politicalOrganizationRepository.findBySlug(slug);
    if (!organization) return null;
    return {
      websiteUrl: organization.websiteUrl,
      snsUrls: organization.snsUrls,
      photoVersion: OrganizationProfile.photoVersion(organization.photoPath),
    };
  }
}
