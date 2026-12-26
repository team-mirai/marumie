import "server-only";
import type { PoliticianPhotoRepository } from "@/server/contexts/research-fund/domain/repositories/politician-photo-repository.interface";
import type { PoliticianPhotoStorage } from "@/server/contexts/research-fund/domain/repositories/politician-photo-storage.interface";
import { canServePoliticianPhoto } from "@/server/contexts/research-fund/domain/services/research-fund-page-access";
import { parsePoliticianPathSegment } from "@/shared/research-fund/preview-path";

const SIGNED_URL_EXPIRES_IN = 300;

interface GetPoliticianPhotoUrlParams {
  pathSlug: string;
  previewSecret: string | null;
}

export class GetPoliticianPhotoUrlUsecase {
  constructor(
    private repository: PoliticianPhotoRepository,
    private storage: PoliticianPhotoStorage,
  ) {}

  async execute({ pathSlug, previewSecret }: GetPoliticianPhotoUrlParams): Promise<string | null> {
    const { slug, previewToken } = parsePoliticianPathSegment(pathSlug);
    const source = await this.repository.findPhoto(slug);
    if (!source?.photoPath) return null;
    const canServe = canServePoliticianPhoto({
      slug,
      isPublic: source.isPublic,
      isComingSoon: source.isComingSoon,
      previewToken,
      previewSecret,
    });
    if (!canServe) return null;
    return await this.storage.createSignedUrl(source.photoPath, SIGNED_URL_EXPIRES_IN);
  }
}
