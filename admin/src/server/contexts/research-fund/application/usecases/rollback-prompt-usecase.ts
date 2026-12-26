import "server-only";
import {
  validatePromptOwnerId,
  validatePromptVersion,
} from "@/server/contexts/research-fund/domain/models/prompt";
import type { PromptRepository } from "@/server/contexts/research-fund/domain/repositories/prompt-repository.interface";

export class RollbackPromptUsecase {
  constructor(private repository: PromptRepository) {}

  async execute(politicianId: string, version: unknown): Promise<void> {
    validatePromptOwnerId(politicianId);
    await this.repository.activate(politicianId, validatePromptVersion(version));
  }
}
