"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { mutateJournalReview } from "@/server/contexts/research-fund/presentation/actions/manage-journal-review";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";

export type JournalTarget = Extract<AdminTarget, { kind: "research-fund" }>;

type Result = { success: true } | { success: false; error: string };
type Succeeded<R extends Result> = Extract<R, { success: true }>;

export interface JournalNotice {
  tone?: "error";
  message: string;
  description?: string;
  remaining?: { count: number; note: string };
  warning?: string;
}

interface JournalRun<R extends Result> {
  request: () => Promise<R>;
  notice: (result: Succeeded<R>) => JournalNotice;
  failureDescription?: string;
  onSuccess?: (result: Succeeded<R>) => void;
  clearsChecked?: boolean;
  nextPath?: string;
}

export type JournalMutation = ReturnType<typeof useJournalMutation>;

export function entryTargets(entries: readonly ReviewEntry[]) {
  return entries.map((e) => ({ id: e.id, updatedAt: e.updatedAt }));
}

function notify({ tone, message, description, remaining, warning }: JournalNotice) {
  const text = remaining && remaining.count > 0 ? `${message}（${remaining.note}）` : message;
  const show = tone === "error" ? toast.error : toast.success;
  show(text, { description });
  if (warning) toast.warning(warning);
}

export function useJournalMutation(target: JournalTarget, clearChecked: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function mutate(mutation: Parameters<typeof mutateJournalReview>[2]) {
    return mutateJournalReview(target.politicianId, target.bookId, mutation);
  }

  function run<R extends Result>({
    request,
    notice,
    failureDescription,
    onSuccess,
    clearsChecked = false,
    nextPath,
  }: JournalRun<R>) {
    startTransition(async () => {
      try {
        const result = await request();
        if (!result.success) {
          toast.error(result.error, { description: failureDescription });
          return;
        }
        const succeeded = result as Succeeded<R>;
        notify(notice(succeeded));
        onSuccess?.(succeeded);
        if (clearsChecked) clearChecked();
        if (nextPath === undefined) router.refresh();
        else router.push(nextPath);
      } catch {
        toast.error("通信に失敗しました。再度お試しください");
      }
    });
  }

  return { pending, mutate, run };
}
