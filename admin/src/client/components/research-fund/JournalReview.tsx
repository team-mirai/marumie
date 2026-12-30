"use client";
import { useEffect, useState } from "react";
import { CaretDown, CaretUp, Plus } from "@phosphor-icons/react/dist/ssr";
import { Button, Card, CardContent } from "@/client/components/ui";
import { DuplicateDocumentWarning } from "@/client/components/research-fund/DuplicateDocumentWarning";
import {
  JournalBulkActionBar,
  type BulkAction,
} from "@/client/components/research-fund/JournalBulkActionBar";
import { JournalEditor } from "@/client/components/research-fund/JournalEditor";
import {
  isJournalStatusFilter,
  JournalFilterBar,
} from "@/client/components/research-fund/JournalFilterBar";
import { JournalList, JournalStatusPill } from "@/client/components/research-fund/JournalList";
import { ReceiptReviewDialog } from "@/client/components/research-fund/ReceiptReviewDialog";
import { PayeeLinkDialog } from "@/client/components/research-fund/PayeeLinkDialog";
import { JournalAdvanceDialogs } from "@/client/components/research-fund/journal-review/JournalAdvanceDialogs";
import { JournalCreateDialog } from "@/client/components/research-fund/journal-review/JournalCreateDialog";
import { JournalReceiptNumberDialog } from "@/client/components/research-fund/journal-review/JournalReceiptNumberDialog";
import { JournalRereadDialog } from "@/client/components/research-fund/journal-review/JournalRereadDialog";
import { JournalStatusDialogs } from "@/client/components/research-fund/journal-review/JournalStatusDialogs";
import { useJournalAdvance } from "@/client/components/research-fund/journal-review/useJournalAdvance";
import { useJournalDocument } from "@/client/components/research-fund/journal-review/useJournalDocument";
import { useJournalEdit } from "@/client/components/research-fund/journal-review/useJournalEdit";
import {
  type JournalTarget,
  useJournalMutation,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import { useJournalPayee } from "@/client/components/research-fund/journal-review/useJournalPayee";
import { useJournalReread } from "@/client/components/research-fund/journal-review/useJournalReread";
import { useJournalStatus } from "@/client/components/research-fund/journal-review/useJournalStatus";
import { useJournalSubmission } from "@/client/components/research-fund/journal-review/useJournalSubmission";
import type { DuplicateDocuments } from "@/server/contexts/research-fund/domain/models/duplicate-document";
import {
  acceptsAll,
  JournalOperation,
} from "@/server/contexts/research-fund/domain/models/journal-operation";
import type {
  ReviewAccount,
  ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import {
  payeeSearchQueryFromEntries,
  type PayeeSummary,
} from "@/server/contexts/research-fund/domain/models/payee";
import { canRereadAll } from "@/server/contexts/research-fund/domain/models/scan-reread";
import { WriteFieldset } from "@/client/components/research-fund/ResearchFundWriteAccess";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import {
  EMPTY_JOURNAL_FILTER,
  filterJournalEntries,
  journalEntryIdsOf,
  journalFilterOptions,
  type JournalListFilter,
  lastReviewedEntryId,
  openReceiptLink,
  type ReceiptLink,
  type ReceiptReviewSession,
  showReceiptLinkInAddressBar,
  startReceiptReview,
} from "@/client/lib";

export function JournalReview({
  entries,
  accounts,
  legalCategoryOverrideAllowed,
  advancers,
  payees,
  duplicates,
  maskings,
  target,
  initialStatus,
  initialIds,
  initialReceipt = null,
}: {
  entries: ReviewEntry[];
  accounts: ReviewAccount[];
  legalCategoryOverrideAllowed: boolean;
  advancers: string[];
  payees: PayeeSummary[];
  duplicates: DuplicateDocuments;
  maskings: Record<string, DocumentMasking>;
  target: JournalTarget;
  initialStatus?: string;
  initialIds?: string | readonly string[];
  initialReceipt?: ReceiptLink | null;
}) {
  const [filter, setFilter] = useState<JournalListFilter>({
    ...EMPTY_JOURNAL_FILTER,
    status: isJournalStatusFilter(initialStatus) ? initialStatus : "all",
    entryIds: journalEntryIdsOf(initialIds),
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [review, setReview] = useState<ReceiptReviewSession | null>(
    () =>
      initialReceipt &&
      openReceiptLink(
        initialReceipt,
        filterJournalEntries(entries, filter, { payees, maskings }),
        entries,
      ),
  );
  const [receiptMissing, setReceiptMissing] = useState(initialReceipt !== null && review === null);
  const [heldId, setHeldId] = useState<string | null>(null);
  const [checked, setChecked] = useState<readonly string[]>([]);
  const mutation = useJournalMutation(target, () => setChecked([]));
  const { pending } = mutation;
  const status = useJournalStatus(mutation);
  const edit = useJournalEdit(mutation, (entryId) => {
    setFilter(EMPTY_JOURNAL_FILTER);
    setSelectedId(entryId);
    setHeldId(null);
    setChecked([]);
  });
  const reread = useJournalReread(mutation, target);
  const payee = useJournalPayee(mutation);
  const advance = useJournalAdvance(mutation);
  const journalDocument = useJournalDocument(mutation, target);
  const submission = useJournalSubmission(mutation);
  const payeeNames = new Map(payees.map((p) => [p.id, p.name]));
  const filterContext = { payees, maskings };
  const inAnyStatus = filterJournalEntries(entries, { ...filter, status: "all" }, filterContext);
  const visible = filterJournalEntries(entries, filter, filterContext);
  const selected =
    visible.find((e) => e.id === selectedId) ??
    entries.find((e) => e.id === heldId) ??
    visible[0] ??
    null;
  const index = visible.findIndex((e) => e.id === selected?.id);
  const checkable = visible.filter((e) => e.source !== "grant");
  const checkedEntries = checkable.filter((e) => checked.includes(e.id));
  const allChecked = checkable.length > 0 && checkedEntries.length === checkable.length;
  const checkedKind = checkedEntries.every((e) => e.status === "draft")
    ? "draft"
    : checkedEntries.every((e) => e.status === "approved")
      ? "approved"
      : "mixed";
  const rereadable = canRereadAll(checkedEntries);
  const approvable = acceptsAll(checkedEntries, JournalOperation.approve);
  const assignable = acceptsAll(checkedEntries, JournalOperation.setAdvancedBy);
  const settlable = acceptsAll(checkedEntries, JournalOperation.settle);
  const unsettleable = acceptsAll(checkedEntries, JournalOperation.unsettle);
  const discardable = acceptsAll(checkedEntries, JournalOperation.discard);
  const revertable = acceptsAll(checkedEntries, JournalOperation.revertToDraft);
  const checkedPayeeIds = new Set(checkedEntries.map((e) => e.payeeId));
  const checkedPayeeId = checkedPayeeIds.size === 1 ? [...checkedPayeeIds][0] : null;
  function hasUnsavedEdit() {
    return document.querySelector('[data-journal-dirty="true"]') !== null;
  }
  function allowLeave() {
    return !hasUnsavedEdit() || window.confirm("未保存の変更を破棄して移動しますか？");
  }
  function guardLeave<Args extends unknown[]>(operate: (...args: Args) => void) {
    return (...args: Args) => {
      if (allowLeave()) operate(...args);
    };
  }
  function select(id: string) {
    if (id === selected?.id || pending || !allowLeave()) return;
    setSelectedId(id);
    setHeldId(null);
  }
  function openReceiptReview(entry: ReviewEntry) {
    const session = startReceiptReview(visible, entry);
    if (session === null) return;
    setSelectedId(selected?.id ?? null);
    setHeldId(selected?.id ?? null);
    setReceiptMissing(false);
    setReview(session);
  }
  function closeReceiptReview() {
    if (review === null) return;
    setReview(null);
    showReceiptLinkInAddressBar(null);
    const entryId = lastReviewedEntryId(review, visible);
    if (entryId !== null && entryId !== selected?.id) {
      if (!allowLeave()) return;
      setSelectedId(entryId);
      setHeldId(null);
    } else if (!hasUnsavedEdit()) setHeldId(null);
  }
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        pending ||
        review !== null ||
        edit.creating ||
        reread.rereading ||
        payee.linkingChecked ||
        advance.assigning ||
        advance.settling ||
        status.discarding ||
        status.discardingChecked ||
        status.unpublishing ||
        submission.numbering ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.key !== "ArrowUp" && event.key !== "ArrowDown")
      )
        return;
      const element = event.target;
      if (
        element instanceof HTMLElement &&
        element.closest(
          'input, textarea, select, button, a, [role="combobox"], [role="tab"], [role="menu"], [contenteditable="true"], [role="dialog"]',
        )
      )
        return;
      const next = visible[index + (event.key === "ArrowDown" ? 1 : -1)];
      if (next) {
        event.preventDefault();
        select(next.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  function toggle(id: string) {
    setChecked((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  }
  const duplicatesOf = (entry: ReviewEntry) =>
    entry.status === "draft" && entry.documentId !== null
      ? (duplicates[entry.documentId] ?? [])
      : [];
  function changeFilter(next: JournalListFilter) {
    if (!allowLeave()) return;
    setFilter(next);
    setSelectedId(null);
    setHeldId(null);
    setChecked([]);
  }
  const bulkActions = (
    [
      { shown: true, label: "選択を解除", variant: "outline", onSelect: () => setChecked([]) },
      {
        shown: true,
        label: "支払先をまとめて設定",
        variant: "outline",
        onSelect: guardLeave(() => payee.setLinkingChecked(true)),
      },
      {
        shown: assignable,
        label: "立替者をまとめて設定",
        variant: "outline",
        onSelect: guardLeave(advance.startAssigning),
      },
      {
        shown: unsettleable,
        label: "まとめて未精算に戻す",
        variant: "outline",
        onSelect: () => advance.unsettle(checkedEntries),
      },
      {
        shown: rereadable,
        label: "LLMで読み直す",
        variant: "outline",
        onSelect: guardLeave(() => reread.setRereading(true)),
      },
      {
        shown: discardable,
        label: "まとめて破棄",
        variant: "destructive",
        onSelect: guardLeave(() => status.setDiscardingChecked(true)),
      },
      {
        shown: revertable,
        label: "まとめて下書きに戻す",
        variant: "default",
        onSelect: guardLeave(() => status.revertManyToDraft(checkedEntries)),
      },
      {
        shown: settlable,
        label: "まとめて精算",
        variant: "default",
        onSelect: guardLeave(advance.startSettling),
      },
      {
        shown: approvable,
        label: "まとめて確認済にする",
        variant: "default",
        onSelect: () => status.approveMany(checkedEntries),
      },
    ] satisfies (BulkAction & { shown: boolean })[]
  ).filter((action) => action.shown);
  return (
    <div className="flex flex-col gap-2.5 xl:h-[calc(100vh-2.5rem)]">
      <div className="flex min-h-9 flex-wrap items-center gap-3">
        <h1 className="text-lg font-bold tracking-[0.04em]">仕訳の確認・編集</h1>
        <span className="text-xs text-muted-foreground">
          {target.name}・<span className="font-latin">{target.year}</span>年
        </span>
        <WriteFieldset>
          <div className="ml-auto flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={pending}
              onClick={guardLeave(() => submission.setNumbering(true))}
            >
              領収書等番号を振る
            </Button>
            <Button
              size="sm"
              className="text-xs"
              disabled={pending}
              onClick={guardLeave(() => edit.setCreating(true))}
            >
              <Plus aria-hidden />
              手動で仕訳を作成
            </Button>
          </div>
        </WriteFieldset>
      </div>
      {receiptMissing && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-md bg-destructive-hover px-3 py-1.5 text-xs text-destructive"
        >
          <p>リンクの領収書が、この帳簿に見つかりません</p>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setReceiptMissing(false);
              showReceiptLinkInAddressBar(null);
            }}
          >
            閉じる
          </Button>
        </div>
      )}
      <JournalFilterBar
        filter={filter}
        options={journalFilterOptions(entries, filter, filterContext)}
        statusCounts={{
          all: inAnyStatus.length,
          draft: inAnyStatus.filter((e) => e.status === "draft").length,
          approved: inAnyStatus.filter((e) => e.status === "approved").length,
          published: inAnyStatus.filter((e) => e.status === "published").length,
        }}
        disabled={pending}
        onChange={changeFilter}
      />
      <div className="grid gap-3 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_400px] min-[1440px]:grid-cols-[minmax(0,1fr)_452px]">
        <JournalList
          visible={visible}
          entries={entries}
          selectedId={selected?.id ?? null}
          checked={checked}
          checkable={checkable}
          pending={pending}
          payeeNames={payeeNames}
          maskings={maskings}
          isDuplicated={(entry) => duplicatesOf(entry).length > 0}
          onSelect={select}
          onOpenReceipt={openReceiptReview}
          onToggle={toggle}
          onToggleAll={() => setChecked(allChecked ? [] : checkable.map((e) => e.id))}
          overlay={
            checkedEntries.length > 0 && (
              <WriteFieldset>
                <JournalBulkActionBar
                  count={checkedEntries.length}
                  mixed={checkedKind === "mixed"}
                  pending={pending}
                  actions={bulkActions}
                />
              </WriteFieldset>
            )
          }
        />
        <Card className="gap-0 overflow-hidden py-0 xl:min-h-0">
          {selected ? (
            <>
              <div className="flex shrink-0 items-center gap-3 border-b border-border-soft px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-[14.5px] font-bold">{selected.description}</h2>
                    <JournalStatusPill status={selected.status} />
                  </div>
                  <p className="font-latin text-[11px] text-muted-foreground">
                    {index + 1} / {visible.length}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="前へ"
                  disabled={pending || index <= 0}
                  onClick={() => select(visible[index - 1].id)}
                >
                  <CaretUp aria-hidden />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="次へ"
                  disabled={pending || index >= visible.length - 1}
                  onClick={() => select(visible[index + 1].id)}
                >
                  <CaretDown aria-hidden />
                </Button>
              </div>
              <JournalEditor
                key={`${selected.id}:${selected.updatedAt}`}
                entry={selected}
                entries={entries}
                accounts={accounts}
                legalCategoryOverrideAllowed={legalCategoryOverrideAllowed}
                advancers={advancers}
                payees={payees}
                target={target}
                documentMasking={selected.documentId ? maskings[selected.documentId] : undefined}
                banner={
                  <DuplicateDocumentWarning
                    duplicates={duplicatesOf(selected)}
                    bookId={target.bookId}
                    politicianId={target.politicianId}
                    className="rounded-md border border-destructive px-2.5 py-1.5"
                  />
                }
                pending={pending}
                allowLeave={allowLeave}
                onSave={(input, approve, advancedBy) =>
                  edit.save(selected, input, approve, advancedBy)
                }
                onDiscard={() => status.setDiscarding(true)}
                onUnpublish={() => status.setUnpublishing(true)}
                onRevertToDraft={guardLeave(() => status.revertToDraft(selected))}
                onSetAdvancedBy={guardLeave((name) => advance.assign([selected], name))}
                onSettle={guardLeave((date) => advance.settle([selected], date))}
                onUnsettle={guardLeave(() => advance.unsettle([selected]))}
                onSetReceiptAbsent={guardLeave((absent) =>
                  submission.setReceiptAbsent(selected, absent),
                )}
                onSaveReceiptAbsenceReason={guardLeave((reason) =>
                  submission.saveReceiptAbsenceReason(selected, reason),
                )}
                onSetLegalCategoryOverride={guardLeave((override) =>
                  submission.setLegalCategoryOverride(selected, override),
                )}
                onAttachDocument={guardLeave((file) => journalDocument.attach(selected, file))}
                onReplaceDocument={guardLeave((file) => journalDocument.replace(selected, file))}
                onCompareDocument={() => openReceiptReview(selected)}
                onLinkPayee={guardLeave(payee.link)}
                onCreatePayee={guardLeave(payee.createAndLink)}
              />
            </>
          ) : (
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">
                仕訳を作成すると、ここで確認できます。
              </p>
            </CardContent>
          )}
        </Card>
      </div>
      {review !== null && (
        <ReceiptReviewDialog
          session={review}
          entries={entries}
          maskings={maskings}
          payeeNames={payeeNames}
          target={target}
          onMove={(index) => setReview((current) => current && { ...current, index })}
          onClose={closeReceiptReview}
        />
      )}
      <JournalCreateDialog
        edit={edit}
        accounts={accounts}
        year={target.year}
        pending={pending}
        allowLeave={allowLeave}
      />
      <JournalRereadDialog
        reread={reread}
        entries={entries}
        checkedEntries={checkedEntries}
        pending={pending}
      />
      <JournalReceiptNumberDialog submission={submission} entries={entries} pending={pending} />
      <JournalStatusDialogs
        status={status}
        selected={selected}
        checkedEntries={checkedEntries}
        pending={pending}
      />
      <JournalAdvanceDialogs
        advance={advance}
        advancers={advancers}
        checkedEntries={checkedEntries}
        pending={pending}
      />
      <PayeeLinkDialog
        key={`payee-link:${payee.linkingChecked}`}
        open={payee.linkingChecked}
        onOpenChange={payee.setLinkingChecked}
        description={`選択中の${checkedEntries.length}件に同じ支払先を紐づけます。支払先は議員課に提出する帳簿に使う情報で、公開ページの内容は変わりません。`}
        payees={payees}
        currentPayeeId={checkedPayeeId}
        target={target}
        defaultSearchQuery={payeeSearchQueryFromEntries(checkedEntries)}
        pending={pending}
        onLink={(payeeId) => payee.link(checkedEntries, payeeId)}
        onCreate={(input) => payee.createAndLink(checkedEntries, input)}
      />
    </div>
  );
}
