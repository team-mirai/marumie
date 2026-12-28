"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import { ArrowsLeftRight, CaretDown, Check } from "@phosphor-icons/react/dist/ssr";
import { toast } from "sonner";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/client/components/ui";
import { cn } from "@/client/lib";
import { filterAdminTargetChoiceGroups } from "@/client/lib/admin-target-search";
import { sameOriginUrl } from "@/client/lib/same-origin-url";
import { confirmLeavingUnsavedChanges, forgetUnsavedChanges } from "@/client/lib/unsaved-changes";
import { useAdminTarget } from "@/client/components/layout/AdminTargetProvider";
import type { AdminTargetChoice } from "@/server/contexts/shared/domain/models/admin-target-choice";
import type { TargetScreen } from "@/server/contexts/shared/domain/models/admin-target-destination";
import { selectAdminTarget } from "@/server/contexts/shared/presentation/actions/select-admin-target";

const KIND_LABELS: Record<AdminTargetChoice["kind"], string> = {
  "research-fund": "調査研究費・議員室",
  "political-organization": "政治資金・政治団体",
};

const OPTION_CLASS_NAME =
  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] outline-none transition-colors duration-150 ease-out hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-disabled-foreground";

export function useSwitchTarget() {
  const { currentTarget, syncKey } = useAdminTarget();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);

  async function switchTo(key: string, open?: TargetScreen) {
    if (busy || !confirmLeavingUnsavedChanges()) return;
    setBusy(true);
    try {
      const result = await selectAdminTarget(key, pathname, open);
      if (!result.success) {
        toast.error(result.error);
        setBusy(false);
        return;
      }
      try {
        if (key !== currentTarget?.key)
          localStorage.setItem(
            syncKey,
            JSON.stringify({ destination: result.destination, nonce: Date.now() }),
          );
      } catch {
        // why: ブラウザの設定によっては localStorage に触れるだけで例外になる
      }
      forgetUnsavedChanges();
      const url = sameOriginUrl(result.destination);
      if (url === null) window.location.reload();
      else window.location.assign(url);
    } catch {
      toast.error("切り替えに失敗しました。もう一度お試しください");
      setBusy(false);
    }
  }
  return { busy, switchTo };
}

function TargetOption({
  choice,
  showKind,
  busy,
  onSelect,
  onLeave,
}: {
  choice: AdminTargetChoice;
  showKind: boolean;
  busy: boolean;
  onSelect: (key: string) => void;
  onLeave: () => void;
}) {
  const { currentChoice } = useAdminTarget();
  const { pick } = choice;
  const current = choice.id === currentChoice?.id;
  const label = (
    <span className="min-w-0 flex-1">
      <span className="block break-words">{choice.name}</span>
      {showKind && (
        <span className="block text-[10px] text-muted-foreground">{KIND_LABELS[choice.kind]}</span>
      )}
    </span>
  );
  if (pick.type === "create-book")
    return (
      <Link
        href={pick.href}
        data-target-option
        className={OPTION_CLASS_NAME}
        onClick={(event) => {
          if (confirmLeavingUnsavedChanges()) onLeave();
          else event.preventDefault();
        }}
      >
        {label}
        <span className="shrink-0 text-[10px] text-muted-foreground">年度帳簿なし</span>
      </Link>
    );
  return (
    <button
      type="button"
      data-target-option
      disabled={busy}
      aria-pressed={current}
      className={cn(OPTION_CLASS_NAME, current && "bg-accent font-bold text-accent-foreground")}
      onClick={() => (current ? onLeave() : onSelect(pick.key))}
    >
      {label}
      {current && <Check className="shrink-0" aria-hidden="true" />}
    </button>
  );
}

function TargetListPopover({
  side = "bottom",
  children,
}: {
  side?: "bottom" | "right";
  children: ReactNode;
}) {
  const { choiceGroups } = useAdminTarget();
  const { busy, switchTo } = useSwitchTarget();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const contentRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const groups = filterAdminTargetChoiceGroups(choiceGroups, query);

  function onOpenChange(next: boolean) {
    if (busy) return;
    setOpen(next);
    if (next) setQuery("");
  }

  function moveFocus(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || (event.key !== "ArrowDown" && event.key !== "ArrowUp"))
      return;
    const stops = [
      ...(contentRef.current?.querySelectorAll<HTMLElement>("input, [data-target-option]") ?? []),
    ];
    const index = stops.findIndex((stop) => stop === document.activeElement);
    event.preventDefault();
    stops[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        side={side}
        aria-label="対象を選ぶ"
        className="space-y-3"
        onKeyDown={moveFocus}
      >
        <Input
          type="search"
          value={query}
          aria-label="対象を名前で検索"
          placeholder="名前で検索"
          onChange={(event) => setQuery(event.target.value)}
        />
        {groups.map((group, index) => (
          <section key={group.title} aria-labelledby={`${headingId}-${index}`}>
            <h2
              id={`${headingId}-${index}`}
              className="mb-1 px-2.5 text-[11px] font-bold text-muted-foreground"
            >
              {group.title}
            </h2>
            {group.choices.map((choice) => (
              <TargetOption
                key={choice.id}
                choice={choice}
                showKind={group.choices.some(({ kind }) => kind !== group.choices[0].kind)}
                busy={busy}
                onSelect={switchTo}
                onLeave={() => setOpen(false)}
              />
            ))}
          </section>
        ))}
        {groups.length === 0 && (
          <p className="px-2.5 text-xs text-muted-foreground">
            {choiceGroups.length === 0 ? "選べる対象がありません" : "一致する対象がありません"}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

function YearMenu({
  choice,
  currentYear,
  collapsed,
}: {
  choice: AdminTargetChoice;
  currentYear: number;
  collapsed: boolean;
}) {
  const { currentTarget } = useAdminTarget();
  const { busy, switchTo } = useSwitchTarget();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          aria-label={`現在の年度を切り替え：${currentYear}年度`}
          className={cn("w-full", collapsed ? "px-0 text-[11px]" : "justify-between")}
        >
          <span>
            <span className="font-latin">{currentYear}</span>
            {!collapsed && "年度"}
          </span>
          {!collapsed && <CaretDown className="shrink-0" aria-hidden="true" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side={collapsed ? "right" : "bottom"}
        className="max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto"
      >
        {choice.years.map(({ year, key }) => {
          const current = key === currentTarget?.key;
          return (
            <DropdownMenuItem
              key={key}
              role="menuitemradio"
              aria-checked={current}
              className={cn(current && "bg-accent text-accent-foreground")}
              onSelect={() => {
                if (!current) switchTo(key);
              }}
            >
              <span className="flex-1">
                <span className="font-latin">{year}</span>年度
              </span>
              {current && <Check className="shrink-0" aria-hidden="true" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ChangeTargetButton() {
  return (
    <TargetListPopover>
      <Button variant="outline" size="sm">
        対象を切り替え
      </Button>
    </TargetListPopover>
  );
}

export function TargetSelector({ collapsed }: { collapsed: boolean }) {
  const { currentChoice, currentTarget } = useAdminTarget();
  const readOnly = currentChoice !== null && !currentChoice.writable;
  const current = currentTarget ?? currentChoice;
  const name = current?.name ?? "対象を選択してください";
  return (
    <section
      aria-label="現在の対象"
      className={cn(
        "mb-5 shrink-0 space-y-2 rounded-lg border border-ring bg-accent text-accent-foreground",
        collapsed ? "p-1" : "p-3",
      )}
    >
      {!collapsed && (
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span>{current ? KIND_LABELS[current.kind] : "現在の対象"}</span>
          {readOnly && (
            <span className="shrink-0 rounded-full border border-ring bg-card px-2 py-0.5 font-bold">
              閲覧のみ
            </span>
          )}
        </div>
      )}
      {collapsed && readOnly && (
        <p className="text-center text-[8px] font-bold whitespace-nowrap">閲覧のみ</p>
      )}
      <TargetListPopover side={collapsed ? "right" : "bottom"}>
        <Button
          variant="outline"
          size="sm"
          aria-label={`現在の対象を切り替え：${name}${readOnly ? "（閲覧のみ）" : ""}`}
          title={name}
          className={cn("w-full", collapsed ? "px-0" : "justify-between")}
        >
          {collapsed ? (
            <ArrowsLeftRight aria-hidden="true" />
          ) : (
            <>
              <span className="min-w-0 truncate">{name}</span>
              <CaretDown className="shrink-0" aria-hidden="true" />
            </>
          )}
        </Button>
      </TargetListPopover>
      {currentChoice && currentTarget && (
        <YearMenu choice={currentChoice} currentYear={currentTarget.year} collapsed={collapsed} />
      )}
    </section>
  );
}
