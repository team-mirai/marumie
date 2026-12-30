"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import type { Icon } from "@phosphor-icons/react";
import {
  ArrowsLeftRight,
  Bank,
  CaretDown,
  CaretUpDown,
  Check,
  MagnifyingGlass,
  User,
} from "@phosphor-icons/react/dist/ssr";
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
import {
  adminTargetSearchLabel,
  filterAdminTargetChoiceGroups,
} from "@/client/lib/admin-target-search";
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

const KIND_ICONS: Record<AdminTargetChoice["kind"], Icon> = {
  "research-fund": User,
  "political-organization": Bank,
};

const SWITCHER_ROW_CLASS_NAME =
  "flex w-full cursor-pointer items-center gap-2 px-3 text-left outline-none transition-colors duration-150 ease-out first:rounded-t-lg last:rounded-b-lg hover:bg-card/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:text-disabled-foreground";

const OPTION_CLASS_NAME =
  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] outline-none transition-colors duration-150 ease-out hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-disabled-foreground";

export function useSwitchTarget() {
  const { currentTarget, syncKey } = useAdminTarget();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);

  async function switchTo(key: string, open?: TargetScreen, search = "") {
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
      const url = sameOriginUrl(`${result.destination}${search}`);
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
  const KindIcon = KIND_ICONS[choice.kind];
  const label = (
    <>
      <KindIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate" title={choice.name}>
        {choice.name}
        {showKind && <span className="sr-only"> {KIND_LABELS[choice.kind]}</span>}
      </span>
    </>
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
        <span className="shrink-0 text-[11px] text-muted-foreground">年度帳簿なし</span>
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
      {current && <Check className="size-4 shrink-0" aria-hidden="true" />}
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
  const searchLabel = adminTargetSearchLabel(choiceGroups);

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
        className="w-[300px] p-2 shadow-lg"
        onKeyDown={moveFocus}
      >
        <div className="relative mb-1.5">
          <MagnifyingGlass
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            aria-label={searchLabel}
            placeholder={searchLabel}
            className="h-8 pl-8 text-xs md:text-xs"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {groups.map((group, index) => (
          <section
            key={group.title}
            aria-labelledby={`${headingId}-${index}`}
            className="relative py-1"
          >
            <h2
              id={`${headingId}-${index}`}
              className="px-2 pb-1 text-[11px] font-semibold text-muted-foreground"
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
          <p className="px-2 py-1.5 text-xs text-muted-foreground">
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
  const label = `現在の年度を切り替え：${currentYear}年度`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {collapsed ? (
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={label}
            className="w-full px-0 text-[11px]"
          >
            <span className="font-latin">{currentYear}</span>
          </Button>
        ) : (
          <button
            type="button"
            disabled={busy}
            aria-label={label}
            className={cn(
              SWITCHER_ROW_CLASS_NAME,
              "border-t border-ring/50 py-1.5 text-xs font-bold",
            )}
          >
            <span className="flex-1">
              <span className="font-latin">{currentYear}</span>年度
            </span>
            <CaretDown className="size-3 shrink-0" aria-hidden="true" />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side={collapsed ? "right" : "bottom"}
        className={cn(
          "max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto p-2 shadow-lg",
          !collapsed && "w-(--radix-dropdown-menu-trigger-width)",
        )}
      >
        {choice.years.map(({ year, key }) => {
          const current = key === currentTarget?.key;
          return (
            <DropdownMenuItem
              key={key}
              role="menuitemradio"
              aria-checked={current}
              className={cn(
                "px-2 text-[13px]",
                current ? "bg-accent text-accent-foreground" : "font-normal",
              )}
              onSelect={() => {
                if (!current) switchTo(key);
              }}
            >
              <span className="flex-1">
                <span className="font-latin">{year}</span>年度
              </span>
              {current && <Check className="size-4 shrink-0" aria-hidden="true" />}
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
  const label = `現在の対象を切り替え：${name}${readOnly ? "（閲覧のみ）" : ""}`;
  const yearMenu = currentChoice && currentTarget && (
    <YearMenu choice={currentChoice} currentYear={currentTarget.year} collapsed={collapsed} />
  );

  if (collapsed)
    return (
      <section
        aria-label="現在の対象"
        className="mb-5 shrink-0 space-y-2 rounded-lg border border-ring bg-accent p-1 text-accent-foreground"
      >
        {readOnly && <p className="text-center text-[8px] font-bold whitespace-nowrap">閲覧のみ</p>}
        <TargetListPopover side="right">
          <Button
            variant="outline"
            size="sm"
            aria-label={label}
            title={name}
            className="w-full px-0"
          >
            <ArrowsLeftRight aria-hidden="true" />
          </Button>
        </TargetListPopover>
        {yearMenu}
      </section>
    );

  return (
    <section
      aria-label="現在の対象"
      className="mb-5 shrink-0 rounded-lg border border-ring bg-accent text-accent-foreground"
    >
      <TargetListPopover>
        <button
          type="button"
          aria-label={label}
          title={name}
          className={cn(SWITCHER_ROW_CLASS_NAME, "pt-2.5 pb-2")}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[10px]">
              {current ? KIND_LABELS[current.kind] : "現在の対象"}
            </span>
            <span className="block truncate text-[13px] font-bold">{name}</span>
          </span>
          <CaretUpDown className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </TargetListPopover>
      {yearMenu}
      {readOnly && <p className="border-t border-ring/50 px-3 py-1.5 text-[11px]">閲覧のみ</p>}
    </section>
  );
}
