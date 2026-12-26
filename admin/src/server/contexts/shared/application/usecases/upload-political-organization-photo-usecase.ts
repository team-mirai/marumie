import "server-only";
import { randomUUID } from "node:crypto";
import { PoliticianPhoto } from "@/shared/models/politician-photo";
import type { IPoliticianPhotoStorage } from "@/server/contexts/shared/domain/repositories/politician-photo-storage.interface";
import type { IPoliticalOrganizationRepository } from "@/server/contexts/shared/domain/repositories/political-organization-repository.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";
import { invalidateWebappCache } from "@/server/contexts/shared/application/services/invalidate-webapp-cache";

export class UploadPoliticalOrganizationPhotoUsecase {
  constructor(
    private repository: IPoliticalOrganizationRepository,
    private storage: IPoliticianPhotoStorage,
    private cacheInvalidator: ICacheInvalidator,
  ) {}

  async execute(id: string, bytes: Uint8Array) {
    const organization = /^[1-9]\d*$/.test(id) ? await this.repository.findById(BigInt(id)) : null;
    if (!organization) throw new Error("政治団体が見つかりません");
    const validation = PoliticianPhoto.validate(bytes);
    if (validation.status === "invalid") throw new Error(validation.message);

    const path = PoliticianPhoto.buildPoliticalOrganizationPath(id, validation.mime, randomUUID());
    await this.storage.upload(path, bytes, validation.mime);
    try {
      await this.repository.setPhotoPath(BigInt(id), path);
    } catch (error) {
      await this.removeQuietly(path);
      throw error;
    }
    if (organization.photoPath) await this.removeQuietly(organization.photoPath);
    return { cacheWarning: await invalidateWebappCache(this.cacheInvalidator) };
  }

  private async removeQuietly(path: string) {
    try {
      await this.storage.remove(path);
    } catch (error) {
      console.error("Political organization photo cleanup error:", error);
    }
  }
}
