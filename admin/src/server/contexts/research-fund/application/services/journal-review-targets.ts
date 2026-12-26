import "server-only";
import { isSerialId } from "@/server/contexts/research-fund/domain/models/entity-id";
import type { OperationRejection } from "@/server/contexts/research-fund/domain/models/journal-operation";
import {
  JournalReviewError,
  type ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";

export type JournalTarget = { id: string; updatedAt: string };

export async function acceptJournalEntry(
  repository: JournalReviewRepository,
  bookId: string,
  id: string,
  updatedAt: string,
  judge: (entry: ReviewEntry) => OperationRejection | null,
) {
  const entry = await repository.find(bookId, id);
  if (!entry) throw new JournalReviewError("仕訳が見つかりません");
  if (entry.updatedAt !== updatedAt)
    throw new JournalReviewError("別の操作で更新されました。画面を再読み込みしてください");
  const rejection = judge(entry);
  if (rejection) throw new JournalReviewError(rejection.one);
  return entry;
}

export async function acceptJournalEntries(
  repository: JournalReviewRepository,
  bookId: string,
  targets: readonly JournalTarget[],
  judge: (entry: ReviewEntry) => OperationRejection | null,
  messages: { action: string; cannot: string; notDone: string; missing?: string },
) {
  const unique = [...new Map(targets.map((target) => [target.id, target])).values()];
  if (unique.length === 0) throw new JournalReviewError(`${messages.action}仕訳を選んでください`);
  if (unique.some((target) => !isSerialId(target.id)))
    throw new JournalReviewError("仕訳IDが不正です");
  const found = new Map(
    (
      await repository.findMany(
        bookId,
        unique.map((target) => target.id),
      )
    ).map((entry) => [entry.id, entry]),
  );
  const accepted: ReviewEntry[] = [];
  const excluded: NonNullable<OperationRejection["bulkExclusion"]>[] = [];
  const rejected: string[] = [];
  for (const target of unique) {
    const entry = found.get(target.id);
    if (!entry) {
      rejected.push(messages.missing ?? "この画面で扱えない仕訳が選ばれています");
      continue;
    }
    if (entry.updatedAt !== target.updatedAt) {
      rejected.push(`「${entry.description}」は別の操作で更新されました`);
      continue;
    }
    const rejection = judge(entry);
    if (!rejection) accepted.push(entry);
    else if (rejection.bulkExclusion) excluded.push(rejection.bulkExclusion);
    else rejected.push(rejection.many);
  }
  if (rejected.length > 0) throw rejectMany(rejected, messages.cannot, messages.notDone);
  return { accepted, excluded };
}

function rejectMany(rejected: readonly string[], cannot: string, notDone: string) {
  const reasons = [...new Set(rejected)];
  const listed = reasons.slice(0, 5).join(" / ");
  const rest = reasons.length > 5 ? ` 他${reasons.length - 5}件` : "";
  return new JournalReviewError(
    `${cannot}仕訳があるため、まとめて${notDone}: ${listed}${rest}。画面を再読み込みしてください`,
  );
}
