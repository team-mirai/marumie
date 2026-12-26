import "server-only";
import type { IPoliticianPhotoStorage } from "@/server/contexts/shared/domain/repositories/politician-photo-storage.interface";

const PREVIEW_EXPIRES_IN = 60 * 60;

export class GetPoliticianPhotoUrlUsecase {
  constructor(private storage: () => IPoliticianPhotoStorage) {}

  async execute(photoPath: string | null): Promise<string | null> {
    if (!photoPath) return null;
    try {
      return await this.storage().createSignedUrl(photoPath, PREVIEW_EXPIRES_IN);
    } catch (error) {
      console.error("Politician photo preview error:", error);
      return null;
    }
  }
}
