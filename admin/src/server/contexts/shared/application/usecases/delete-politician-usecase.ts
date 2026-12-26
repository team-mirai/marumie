import "server-only";
import { Politician } from "@/shared/models/politician";
import type { IPoliticianPhotoStorage } from "@/server/contexts/shared/domain/repositories/politician-photo-storage.interface";
import type { IPoliticianRepository } from "@/server/contexts/shared/domain/repositories/politician-repository.interface";

export class DeletePoliticianUsecase {
  constructor(
    private repository: IPoliticianRepository,
    private storage: () => IPoliticianPhotoStorage,
  ) {}

  async execute(id: string) {
    const politician = Politician.isValidId(id) ? await this.repository.findById(id) : null;
    if (!politician) throw new Error("議員が見つかりません");
    await this.repository.delete(id);
    if (!politician.photoPath) return;
    try {
      await this.storage().remove(politician.photoPath);
    } catch (error) {
      console.error("Politician photo cleanup error:", error);
    }
  }
}
