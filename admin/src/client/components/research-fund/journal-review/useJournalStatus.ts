"use client";
import { useState } from "react";
import {
  entryTargets,
  type JournalMutation,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";

export function useJournalStatus({ mutate, run }: JournalMutation) {
  const [discarding, setDiscarding] = useState(false);
  const [discardingChecked, setDiscardingChecked] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);

  function approveMany(entries: readonly ReviewEntry[]) {
    run({
      request: () => mutate({ type: "approve-many", targets: entryTargets(entries) }),
      notice: ({ approved: { approved, skipped } = { approved: 0, skipped: 0 } }) => ({
        message: `${approved}件を確認済にしました`,
        remaining: {
          count: skipped,
          note: `科目が要確認の${skipped}件は下書きのまま残しました`,
        },
      }),
      clearsChecked: true,
    });
  }

  function discardMany(entries: readonly ReviewEntry[]) {
    run({
      request: () => mutate({ type: "discard-many", targets: entryTargets(entries) }),
      notice: ({ discarded = 0 }) => ({ message: `${discarded}件の仕訳を破棄しました` }),
      onSuccess: () => setDiscardingChecked(false),
      clearsChecked: true,
    });
  }

  function revertManyToDraft(entries: readonly ReviewEntry[]) {
    run({
      request: () => mutate({ type: "revert-many-to-draft", targets: entryTargets(entries) }),
      notice: ({ reverted = 0 }) => ({ message: `${reverted}件の仕訳を下書きに戻しました` }),
      clearsChecked: true,
    });
  }

  function unpublish(entry: ReviewEntry) {
    run({
      request: () => mutate({ type: "unpublish", id: entry.id, updatedAt: entry.updatedAt }),
      notice: ({ cacheWarning }) => ({
        message: "確認済に戻しました。修正して改めて公開できます",
        warning: cacheWarning
          ? `確認済に戻しましたが、まる見えの更新に失敗しました: ${cacheWarning}`
          : undefined,
      }),
      onSuccess: () => setUnpublishing(false),
    });
  }

  function revertToDraft(entry: ReviewEntry) {
    run({
      request: () => mutate({ type: "revert-to-draft", id: entry.id, updatedAt: entry.updatedAt }),
      notice: () => ({ message: "下書きに戻しました" }),
    });
  }

  function discard(entry: ReviewEntry) {
    run({
      request: () => mutate({ type: "discard", id: entry.id, updatedAt: entry.updatedAt }),
      notice: () => ({ message: "仕訳を破棄しました" }),
      onSuccess: () => setDiscarding(false),
    });
  }

  return {
    discarding,
    setDiscarding,
    discardingChecked,
    setDiscardingChecked,
    unpublishing,
    setUnpublishing,
    approveMany,
    discardMany,
    revertManyToDraft,
    unpublish,
    revertToDraft,
    discard,
  };
}
