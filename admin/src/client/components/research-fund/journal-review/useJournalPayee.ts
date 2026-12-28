"use client";
import { useState } from "react";
import {
  entryTargets,
  type JournalMutation,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import type { PayeeFormInput } from "@/server/contexts/research-fund/domain/models/payee";

export function useJournalPayee({ mutate, run }: JournalMutation) {
  const [linkingChecked, setLinkingChecked] = useState(false);

  function link(entries: readonly ReviewEntry[], payeeId: string | null) {
    run({
      request: () => mutate({ type: "set-payee", targets: entryTargets(entries), payeeId }),
      notice: ({ payeeLink: { updated, payee } = { updated: 0, payee: null } }) => ({
        message:
          payee === null
            ? `${updated}件の支払先を外しました`
            : `${updated}件の支払先を「${payee.name}」にしました`,
      }),
      onSuccess: () => setLinkingChecked(false),
      clearsChecked: true,
    });
  }

  function createAndLink(entries: readonly ReviewEntry[], input: PayeeFormInput) {
    run({
      request: () =>
        mutate({ type: "create-payee-and-link", targets: entryTargets(entries), payee: input }),
      notice: ({ payeeLink }) => ({
        message: `支払先「${payeeLink?.payee?.name ?? input.name}」を作成し、${payeeLink?.updated ?? 0}件に紐づけました`,
      }),
      onSuccess: () => setLinkingChecked(false),
      clearsChecked: true,
    });
  }

  return { linkingChecked, setLinkingChecked, link, createAndLink };
}
