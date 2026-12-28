"use client";
import { useRef } from "react";
import { CaretDown, MagnifyingGlass, X } from "@phosphor-icons/react/dist/ssr";
import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuTrigger,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/client/components/ui";
import {
  clearJournalFilterValues,
  cn,
  EMPTY_JOURNAL_FILTER,
  hasJournalFilter,
  type JournalFilterKey,
  type JournalFilterOptions,
  type JournalListFilter,
  summarizeJournalFilterValues,
  toggleJournalFilterValue,
} from "@/client/lib";

const statuses: Record<JournalListFilter["status"], string> = {
  all: "すべて",
  draft: "下書き",
  approved: "確認済",
  published: "公開中",
};

const fields: { label: string; groups: { key: JournalFilterKey; label: string }[] }[] = [
  { label: "月", groups: [{ key: "month", label: "月" }] },
  { label: "公開領収書", groups: [{ key: "receipt", label: "公開領収書" }] },
  { label: "支払先", groups: [{ key: "payee", label: "支払先" }] },
  {
    label: "立替",
    groups: [
      { key: "settlement", label: "精算の状態" },
      { key: "advancer", label: "立替者" },
    ],
  },
  { label: "科目", groups: [{ key: "account", label: "科目" }] },
];

export function isJournalStatusFilter(
  value: string | undefined,
): value is JournalListFilter["status"] {
  return value !== undefined && Object.hasOwn(statuses, value);
}

export function JournalFilterBar({
  filter,
  options,
  statusCounts,
  disabled,
  onChange,
}: {
  filter: JournalListFilter;
  options: JournalFilterOptions;
  statusCounts: Record<JournalListFilter["status"], number>;
  disabled: boolean;
  onChange: (filter: JournalListFilter) => void;
}) {
  return (
    <section
      aria-labelledby="journal-filter-heading"
      className="flex shrink-0 items-start gap-3 rounded-lg border border-border bg-card px-3 py-2"
    >
      <h2
        id="journal-filter-heading"
        className="shrink-0 text-xs leading-8 font-bold whitespace-nowrap"
      >
        絞り込み
      </h2>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={filter.status}
            onValueChange={(value) => {
              if (!disabled && isJournalStatusFilter(value)) onChange({ ...filter, status: value });
            }}
          >
            <TabsList aria-label="仕訳の状態" className="h-8">
              {Object.entries(statuses).map(([key, label]) => (
                <TabsTrigger key={key} value={key} className="flex-none px-3.5 text-xs">
                  {label}{" "}
                  <span className="font-latin">
                    {statusCounts[key as JournalListFilter["status"]]}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="relative">
            <MagnifyingGlass
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="科目・項目・支払先で検索"
              placeholder="科目・項目・支払先で検索"
              value={filter.query}
              disabled={disabled}
              className="h-8 w-56 pl-8 text-xs"
              onChange={(event) => onChange({ ...filter, query: event.target.value })}
            />
          </div>
          {filter.entryIds.length > 0 && (
            <div className="inline-flex h-8 items-center rounded-md border border-primary-active bg-accent text-xs font-bold text-accent-foreground">
              <span className="pl-3">
                指定した仕訳 <span className="font-latin">{filter.entryIds.length}</span>件
              </span>
              <button
                type="button"
                aria-label="指定した仕訳の条件を外す"
                disabled={disabled}
                onClick={() => onChange({ ...filter, entryIds: [] })}
                className="flex h-full shrink-0 cursor-pointer items-center rounded-md pr-2 pl-1 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-disabled-foreground"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </div>
          )}
          {hasJournalFilter(filter) && (
            <Button
              variant="link"
              size="sm"
              className="ml-auto h-8 px-2 text-xs"
              disabled={disabled}
              onClick={() => onChange(EMPTY_JOURNAL_FILTER)}
            >
              すべて解除
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">
          {fields.map((field) => (
            <FilterSelect
              key={field.label}
              field={field}
              filter={filter}
              options={options}
              disabled={disabled}
              onChange={onChange}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function FilterSelect({
  field,
  filter,
  options,
  disabled,
  onChange,
}: {
  field: (typeof fields)[number];
  filter: JournalListFilter;
  options: JournalFilterOptions;
  disabled: boolean;
  onChange: (filter: JournalListFilter) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const keys = field.groups.map((group) => group.key);
  const groups = field.groups.filter((group) => options[group.key].length > 0);
  const summary = summarizeJournalFilterValues(filter, keys, options);
  const active = keys.some((key) => filter.values[key].length > 0);
  const text = active ? `${field.label}：${summary}` : field.label;
  return (
    <div
      className={cn(
        "inline-flex h-8 max-w-52 items-center rounded-md border text-xs",
        active
          ? "min-w-0 border-primary-active bg-accent font-bold text-accent-foreground"
          : "shrink-0 border-border bg-input",
      )}
    >
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          ref={triggerRef}
          disabled={disabled}
          title={active ? text : undefined}
          className={cn(
            "flex h-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md pl-3 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-disabled-foreground",
            active ? "pr-1.5" : "pr-3",
          )}
        >
          <span className="truncate">{text}</span>
          <CaretDown aria-hidden className="size-3 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-[min(var(--radix-dropdown-menu-content-available-height),360px)] max-w-80 min-w-48 overflow-y-auto"
        >
          {groups.length === 0 && (
            <p className="px-3 py-1.5 text-xs text-muted-foreground">選べる値がありません</p>
          )}
          {groups.map((group, index) => (
            <DropdownMenuGroup
              key={group.key}
              aria-label={group.label}
              className={cn(index > 0 && "mt-1 border-t border-border-soft pt-1")}
            >
              {options[group.key].map((option) => (
                <DropdownMenuCheckboxItem
                  key={option.value}
                  checked={filter.values[group.key].includes(option.value)}
                  disabled={disabled}
                  variant={option.needsAction ? "destructive" : "default"}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={() =>
                    onChange(toggleJournalFilterValue(filter, group.key, option.value))
                  }
                >
                  <span className="min-w-0 flex-1 break-words">{option.label}</span>
                  {option.amount !== undefined && (
                    <span className="font-latin">¥{option.amount.toLocaleString("ja-JP")}</span>
                  )}
                  <span className="font-latin">{option.count}</span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {active && (
        <button
          type="button"
          aria-label={`${field.label}の条件を外す`}
          disabled={disabled}
          onClick={() => {
            onChange(clearJournalFilterValues(filter, keys));
            triggerRef.current?.focus();
          }}
          className="flex h-full shrink-0 cursor-pointer items-center rounded-md pr-2 pl-1 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-disabled-foreground"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      )}
    </div>
  );
}
