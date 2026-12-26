import { isSerialId } from "@/server/contexts/research-fund/domain/models/entity-id";

export const PROMPT_BODY_MAX_LENGTH = 20000;

export type PromptKind = "receipt" | "address-search";

export interface PromptRecord {
  id: string;
  version: number;
  body: string;
  isActive: boolean;
  updatedAt: string;
  jobCount: number | null;
}

export interface PromptVersion extends PromptRecord {
  summary: string;
}

export interface PromptOverview {
  versions: readonly PromptVersion[];
  body: string;
  activeVersion: number | null;
  nextVersion: number;
  automaticPrompt: string;
}

export interface PromptTestDocument {
  id: string;
  originalFilename: string;
  mime: string;
}

export class PromptError extends Error {}

export function normalizePromptBody(body: unknown): string {
  if (typeof body !== "string") throw new PromptError("プロンプト本文を入力してください");
  const normalized = body.trim();
  if (normalized.length === 0) throw new PromptError("プロンプト本文を入力してください");
  if (normalized.length > PROMPT_BODY_MAX_LENGTH)
    throw new PromptError(`プロンプト本文は${PROMPT_BODY_MAX_LENGTH}文字以内で入力してください`);
  return normalized;
}

export function validatePromptOwnerId(id: string): void {
  if (!isSerialId(id)) throw new PromptError("IDが不正です");
}

export function validatePromptVersion(version: unknown): number {
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1)
    throw new PromptError("版の指定が不正です");
  return version;
}

function countLines(body: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of body.split("\n")) counts.set(line, (counts.get(line) ?? 0) + 1);
  return counts;
}

export function summarizePromptChange(body: string, previousBody: string | null): string {
  if (previousBody === null) return "初版";
  if (previousBody === body) return "本文の変更なし";
  const previousCounts = countLines(previousBody);
  const counts = countLines(body);
  let added = 0;
  let removed = 0;
  for (const line of new Set([...previousCounts.keys(), ...counts.keys()])) {
    const diff = (counts.get(line) ?? 0) - (previousCounts.get(line) ?? 0);
    if (diff > 0) added += diff;
    else removed -= diff;
  }
  if (added === 0 && removed === 0) return "行の並び替え";
  return [added > 0 && `+${added}行`, removed > 0 && `−${removed}行`].filter(Boolean).join("・");
}

export class PromptHistory {
  private constructor(readonly versions: readonly PromptVersion[]) {}

  static fromRecords(records: readonly PromptRecord[]): PromptHistory {
    return new PromptHistory(
      records.map((record, index) => ({
        ...record,
        summary: summarizePromptChange(record.body, records[index + 1]?.body ?? null),
      })),
    );
  }

  get active(): PromptVersion | null {
    return this.versions.find((version) => version.isActive) ?? this.versions[0] ?? null;
  }

  get nextVersion(): number {
    return (this.versions[0]?.version ?? 0) + 1;
  }

  overview(defaultBody: string): Omit<PromptOverview, "automaticPrompt"> {
    const active = this.active;
    return {
      versions: this.versions,
      body: active?.body ?? defaultBody,
      activeVersion: active?.version ?? null,
      nextVersion: this.nextVersion,
    };
  }
}
