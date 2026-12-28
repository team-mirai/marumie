"use client";
import { useState } from "react";
import type {
  JournalMutation,
  JournalNotice,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import type {
  JournalEdit,
  ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";

export function useJournalEdit(
  { mutate, run }: JournalMutation,
  onCreated: (entryId: string) => void,
) {
  const [creating, setCreating] = useState(false);

  function create(input: JournalEdit) {
    run({
      request: () => mutate({ type: "create", input }),
      notice: () => ({ message: "下書きを作成しました" }),
      onSuccess: ({ id }) => {
        if (id) onCreated(id);
        setCreating(false);
      },
    });
  }

  function save(
    entry: ReviewEntry,
    input: JournalEdit,
    approve: boolean,
    advancedBy: string | null,
  ) {
    const done = approve ? "確認済にしました" : "保存しました";
    run({
      request: async () => {
        const result = await mutate({
          type: "save",
          id: entry.id,
          updatedAt: entry.updatedAt,
          input,
          approve,
        });
        if (!result.success) return result;
        const notice: JournalNotice =
          advancedBy === null
            ? { message: done }
            : await saveAdvancedByAfter(
                entry.id,
                result.saved?.updatedAt ?? entry.updatedAt,
                advancedBy,
                done,
              );
        return { success: true as const, notice };
      },
      notice: ({ notice }) => notice,
      failureDescription: advancedBy === null ? undefined : "立替者の変更も保存していません",
    });
  }

  async function saveAdvancedByAfter(
    id: string,
    updatedAt: string,
    advancedBy: string,
    done: string,
  ): Promise<JournalNotice> {
    const failed = (description: string): JournalNotice => ({
      tone: "error",
      message: `仕訳は${done.replace(/しました$/, "")}しましたが、立替者を保存できませんでした`,
      description,
    });
    try {
      const result = await mutate({
        type: "set-advanced-by",
        targets: [{ id, updatedAt }],
        advancedBy,
      });
      if (!result.success) return failed(result.error);
      const saved = result.advance?.advancedBy ?? null;
      return {
        message:
          saved === null
            ? `${done}（立替者を解除しました）`
            : `${done}（立替者を「${saved}」にしました）`,
      };
    } catch {
      return failed("通信に失敗しました。再度お試しください");
    }
  }

  return { creating, setCreating, create, save };
}
