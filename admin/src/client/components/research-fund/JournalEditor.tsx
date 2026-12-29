"use client";
import { useId, useState, type ReactNode } from "react";
import { Info, LockKey, LockSimple, Trash } from "@phosphor-icons/react/dist/ssr";
import { Button, Input, Label } from "@/client/components/ui";
import { JournalAdvanceField } from "@/client/components/research-fund/JournalAdvanceField";
import { JournalDocumentPreview } from "@/client/components/research-fund/JournalDocumentPreview";
import { JournalLegalCategoryOverrideField } from "@/client/components/research-fund/JournalLegalCategoryOverrideField";
import { JournalOfficeRow, TextButton } from "@/client/components/research-fund/JournalOfficeRow";
import { JournalPayeeField } from "@/client/components/research-fund/JournalPayeeField";
import {
  detailLabelClassName,
  JournalPublicFields,
} from "@/client/components/research-fund/JournalPublicFields";
import { JournalReceiptRow } from "@/client/components/research-fund/JournalReceiptRow";
import {
  journalSectionClassName,
  JournalSectionHeading,
} from "@/client/components/research-fund/JournalSectionHeading";
import {
  JournalReceiptAbsenceField,
  JournalReceiptAbsentField,
} from "@/client/components/research-fund/JournalReceiptAbsenceField";
import { useResearchFundReadOnly } from "@/client/components/research-fund/ResearchFundWriteAccess";
import { cn } from "@/client/lib";
import { useUnsavedChanges } from "@/client/lib/unsaved-changes";
import { normalizeAdvancedBy } from "@/server/contexts/research-fund/domain/models/advance";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import type {
  JournalEdit,
  ReviewAccount,
  ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import type { Payee, PayeeFormInput } from "@/server/contexts/research-fund/domain/models/payee";
import type { LegalCategoryOverrideInput } from "@/server/contexts/research-fund/domain/models/legal-category-override";
import {
  canHaveReceiptAbsenceReason,
  canMarkReceiptAbsent,
} from "@/server/contexts/research-fund/domain/models/receipt-absence";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";

type EditingRow = "advance" | "receiptAbsence";

export function JournalEditor({
  entry,
  entries,
  accounts,
  legalCategoryOverrideAllowed,
  advancers,
  payees,
  target,
  documentMasking,
  banner,
  pending: busy,
  allowLeave,
  onSave,
  onDiscard,
  onUnpublish,
  onRevertToDraft,
  onSetAdvancedBy,
  onSettle,
  onUnsettle,
  onSetReceiptAbsent,
  onSaveReceiptAbsenceReason,
  onSetLegalCategoryOverride,
  onAttachDocument,
  onReplaceDocument,
  onCompareDocument,
  onLinkPayee,
  onCreatePayee,
}: {
  entry: ReviewEntry;
  entries: readonly ReviewEntry[];
  accounts: ReviewAccount[];
  legalCategoryOverrideAllowed: boolean;
  advancers: readonly string[];
  payees: readonly Payee[];
  target: Extract<AdminTarget, { kind: "research-fund" }>;
  documentMasking?: DocumentMasking;
  banner?: ReactNode;
  pending: boolean;
  allowLeave: () => boolean;
  onSave: (input: JournalEdit, approve: boolean, advancedBy: string | null) => void;
  onDiscard: () => void;
  onUnpublish: () => void;
  onRevertToDraft: () => void;
  onSetAdvancedBy: (advancedBy: string) => void;
  onSettle: (settledAt: string) => void;
  onUnsettle: () => void;
  onSetReceiptAbsent: (receiptAbsent: boolean) => void;
  onSaveReceiptAbsenceReason: (reason: string) => void;
  onSetLegalCategoryOverride: (override: LegalCategoryOverrideInput | null) => void;
  onAttachDocument: (file: File) => void;
  onReplaceDocument: (file: File) => void;
  onCompareDocument: () => void;
  onLinkPayee: (targets: readonly ReviewEntry[], payeeId: string | null) => void;
  onCreatePayee: (targets: readonly ReviewEntry[], input: PayeeFormInput) => void;
}) {
  const readOnly = useResearchFundReadOnly();
  const pending = busy || readOnly;
  const fieldId = useId();
  const [input, setInput] = useState<JournalEdit>(entry);
  const [advancedBy, setAdvancedBy] = useState(entry.advancedBy ?? "");
  const [edited, setEdited] = useState(false);
  const [editingRow, setEditingRow] = useState<EditingRow | null>(null);
  const [rowDraft, setRowDraft] = useState("");
  const published = entry.status === "published";
  const grant = entry.source === "grant";
  const advanceInForm = !published && JournalOperation.setAdvancedBy(entry) === null;
  const approval = JournalOperation.approve(entry, input.accountKey);
  const approvalBlocked = approval?.bulkExclusion;
  const advanceChanged =
    advanceInForm && !grant && normalizeAdvancedBy(advancedBy) !== entry.advancedBy;
  const dirty = edited || advanceChanged;
  function change<K extends keyof JournalEdit>(key: K, value: JournalEdit[K]) {
    setEdited(true);
    setInput((old) => ({ ...old, [key]: value }));
  }
  function submit(approve: boolean) {
    onSave(input, approve, advanceChanged ? advancedBy : null);
  }
  const originalOf = (row: EditingRow) =>
    (row === "advance" ? entry.advancedBy : entry.receiptAbsenceReason) ?? "";
  useUnsavedChanges(dirty || (editingRow !== null && rowDraft !== originalOf(editingRow)));
  function editRow(row: EditingRow | null) {
    if (
      editingRow !== null &&
      editingRow !== row &&
      rowDraft !== originalOf(editingRow) &&
      !window.confirm("編集中の内容を破棄しますか？")
    )
      return;
    setEditingRow(row);
    setRowDraft(row === null ? "" : originalOf(row));
  }
  const source = (
    <p className="flex items-center gap-1 text-[10.5px] text-subtle-foreground">
      <Info aria-hidden className="size-[13px] shrink-0" />
      {entry.source} ／ {entry.model ?? "—"} ／ プロンプト版 {entry.promptVersion ?? "—"}
    </p>
  );
  return (
    <form
      onSubmit={(e) => {
        // why: React のイベントはポータルの中からも伝わるので、支払先ダイアログのフォームの送信もここに届く
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!published) submit(false);
      }}
      className="flex min-h-0 flex-1 flex-col"
      data-journal-dirty={dirty}
    >
      <div className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-3">
        {banner}
        <JournalDocumentPreview
          grant={grant}
          target={target}
          documentId={entry.documentId}
          pending={pending}
          onAttach={JournalOperation.attachDocument(entry) === null ? onAttachDocument : undefined}
          onReplace={
            JournalOperation.replaceDocument(entry) === null ? onReplaceDocument : undefined
          }
          onCompare={onCompareDocument}
        />
        <JournalPublicFields
          fieldId={fieldId}
          entry={entry}
          input={input}
          accounts={accounts}
          year={target.year}
          readOnly={published}
          disabled={pending}
          notice={
            published && (
              <div className="flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-[7px] text-xs">
                <LockSimple aria-hidden className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1">公開中は、領収書以外を編集できません</span>
                <TextButton className="underline" disabled={pending} onClick={onUnpublish}>
                  確認済に戻す
                </TextButton>
              </div>
            )
          }
          onChange={change}
        >
          {!grant && (
            <JournalReceiptRow
              entry={entry}
              target={target}
              masking={documentMasking}
              onCompare={onCompareDocument}
            />
          )}
          {!grant && (legalCategoryOverrideAllowed || entry.legalCategoryOverride !== null) && (
            <JournalLegalCategoryOverrideField
              entry={entry}
              accounts={accounts}
              allowed={legalCategoryOverrideAllowed}
              pending={pending}
              onSave={onSetLegalCategoryOverride}
            />
          )}
        </JournalPublicFields>
        {!grant && (
          <section
            aria-labelledby={`${fieldId}-office`}
            className={cn(journalSectionClassName, "space-y-0.5")}
          >
            <JournalSectionHeading
              id={`${fieldId}-office`}
              icon={<LockKey aria-hidden className="size-[13px]" />}
              note={
                <span
                  title="支払先・立替者・徴難・書類の事情・備考は事務所内の管理と議員課に提出する帳簿に使う情報で、公開ページには出ません。支払先・立替者・徴難・書類の事情は公開中の仕訳でも変更できます"
                  className="rounded-full border border-disabled-border px-1.5 text-[10px] leading-4 text-muted-foreground"
                >
                  公開されない・公開中も編集可
                </span>
              }
            >
              事務所内の管理
            </JournalSectionHeading>
            <JournalPayeeField
              entry={entry}
              entries={entries}
              payees={payees}
              target={target}
              payeesPath={`/politicians/${target.politicianId}/books/${target.bookId}/payees`}
              allowLeave={allowLeave}
              pending={pending}
              onLink={onLinkPayee}
              onCreate={onCreatePayee}
            />
            {advanceInForm ? (
              <JournalAdvanceField
                entry={entry}
                advancers={advancers}
                pending={pending}
                editing
                value={advancedBy}
                onChange={setAdvancedBy}
                onSettle={onSettle}
                onUnsettle={onUnsettle}
              />
            ) : (
              <JournalAdvanceField
                entry={entry}
                advancers={advancers}
                pending={pending}
                editing={editingRow === "advance"}
                value={rowDraft}
                onChange={setRowDraft}
                onEdit={() => editRow("advance")}
                onCancel={() => editRow(null)}
                onSave={onSetAdvancedBy}
                onSettle={onSettle}
                onUnsettle={onUnsettle}
              />
            )}
            {canMarkReceiptAbsent(entry) && (
              <JournalReceiptAbsentField
                entry={entry}
                pending={pending}
                onChange={onSetReceiptAbsent}
              />
            )}
            {canHaveReceiptAbsenceReason(entry) && (
              <JournalReceiptAbsenceField
                entry={entry}
                pending={pending}
                editing={editingRow === "receiptAbsence"}
                value={rowDraft}
                onChange={setRowDraft}
                onEdit={() => editRow("receiptAbsence")}
                onCancel={() => editRow(null)}
                onSave={onSaveReceiptAbsenceReason}
              />
            )}
            <JournalOfficeRow
              className="border-b-0"
              label={
                published ? (
                  <span className={detailLabelClassName}>備考</span>
                ) : (
                  <Label htmlFor={`${fieldId}-memo`} className={detailLabelClassName}>
                    備考
                  </Label>
                )
              }
            >
              {published ? (
                input.memo ? (
                  <span className="whitespace-pre-wrap">{input.memo}</span>
                ) : (
                  <span className="text-subtle-foreground">—</span>
                )
              ) : (
                <Input
                  id={`${fieldId}-memo`}
                  disabled={pending}
                  value={input.memo}
                  placeholder="事務所内のメモ"
                  className={cn(
                    "h-[30px] border-disabled-border text-[12.5px] md:text-[12.5px]",
                    input.memo !== entry.memo && "border-[1.5px] border-primary",
                  )}
                  onChange={(e) => change("memo", e.target.value)}
                />
              )}
            </JournalOfficeRow>
          </section>
        )}
        {!published && <div className="mt-auto">{source}</div>}
      </div>
      {published ? (
        <div className="shrink-0 border-t border-border-soft px-3.5 py-2">{source}</div>
      ) : (
        <div className="flex shrink-0 items-center gap-2 border-t border-border bg-card px-3.5 py-2.5">
          {JournalOperation.discard(entry) === null && (
            <TextButton
              className="inline-flex items-center gap-1 text-destructive"
              disabled={pending}
              onClick={onDiscard}
            >
              <Trash aria-hidden className="size-3.5" />
              破棄
            </TextButton>
          )}
          <div className="ml-auto flex items-center gap-2">
            {dirty && (
              <span className="flex items-center gap-1 text-[11px] font-bold text-primary-hover">
                <span aria-hidden className="size-[7px] rounded-full bg-primary" />
                未保存の変更
              </span>
            )}
            <Button type="submit" variant="outline" className="text-[12.5px]" disabled={pending}>
              保存
            </Button>
            {(approval === null || approvalBlocked) && (
              <Button
                type="submit"
                className="text-[12.5px]"
                disabled={pending || approvalBlocked !== undefined}
                title={approvalBlocked?.remedy}
                onClick={(e) => {
                  if (e.currentTarget.form?.reportValidity()) {
                    e.preventDefault();
                    submit(true);
                  }
                }}
              >
                確認済にする
              </Button>
            )}
            {JournalOperation.revertToDraft(entry) === null && (
              <Button
                type="button"
                variant="outline"
                className="text-[12.5px]"
                disabled={pending}
                onClick={onRevertToDraft}
              >
                下書きに戻す
              </Button>
            )}
          </div>
        </div>
      )}
    </form>
  );
}
