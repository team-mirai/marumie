import type { PromptRecord } from "@/server/contexts/research-fund/domain/models/prompt";

export interface PromptRepository {
  list(politicianId: string): Promise<PromptRecord[]>;
  create(politicianId: string, body: string, userId: string): Promise<number>;
  activate(politicianId: string, version: number): Promise<void>;
  findActive(politicianId: string): Promise<PromptRecord | null>;
}
