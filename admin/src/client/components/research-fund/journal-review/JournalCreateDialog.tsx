"use client";
import { JournalCreateForm } from "@/client/components/research-fund/JournalCreateForm";
import type { useJournalEdit } from "@/client/components/research-fund/journal-review/useJournalEdit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui";
import {
  isAccountUnconfirmed,
  type ReviewAccount,
} from "@/server/contexts/research-fund/domain/models/journal-review";

export function JournalCreateDialog({
  edit,
  accounts,
  year,
  pending,
  allowLeave,
}: {
  edit: ReturnType<typeof useJournalEdit>;
  accounts: readonly ReviewAccount[];
  year: number;
  pending: boolean;
  allowLeave: () => boolean;
}) {
  return (
    <Dialog
      open={edit.creating}
      onOpenChange={(open) => {
        if (!pending && (open || allowLeave())) edit.setCreating(open);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>手動で仕訳を作成</DialogTitle>
          <DialogDescription>領収書なしの支出を下書きとして登録します。</DialogDescription>
        </DialogHeader>
        <JournalCreateForm
          accounts={accounts.filter((a) => !isAccountUnconfirmed(a.key))}
          year={year}
          pending={pending}
          onCreate={edit.create}
        />
      </DialogContent>
    </Dialog>
  );
}
