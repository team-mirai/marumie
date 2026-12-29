"use client";
import { useRef } from "react";
import { CaretDown, Funnel, MagnifyingGlass, X } from "@phosphor-icons/react/dist/ssr";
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
      className="shrink-0 space-y-2 rounded-lg border border-border bg-card px-3 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2
          id="journal-filter-heading"
          className="mr-1 inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap"
        >
          <Funnel aria-hidden className="size-4" />
          絞り込み
        </h2>
        <Tabs
          value={filter.status}
          onValueChange={(value) => {
            if (!disabled && isJournalStatusFilter(value)) onChange({ ...filter, status: value });
          }}
        >
          <TabsList aria-label="仕訳の状態" className="h-8">
            {Object.entries(statuses).map(([key, label]) => (
              <TabsTrigger key={key} value={key} className="flex-none text-xs">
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
            placeholder="科目・項目・支払先"
            value={filter.query}
            disabled={disabled}
            className="h-8 w-44 pl-8 text-xs md:text-xs"
            onChange={(event) => onChange({ ...filter, query: event.target.value })}
          />
        </div>
      </div>
      <fieldset
        aria-label="項目で絞り込み"
        className="flex min-w-0 flex-wrap items-center gap-2 border-t border-border-soft pt-2"
      >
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
        {filter.entryIds.length > 0 && (
          <div className={cn(filterBoxClass, activeFilterBoxClass)}>
            <span className="inline-flex items-center px-2.5">
              <span>
                指定した仕訳{" "}
                <b>
                  <span className="font-latin">{filter.entryIds.length}</span>件
                </b>
              </span>
            </span>
            <ClearFilterButton
              label="指定した仕訳の条件を外す"
              disabled={disabled}
              onClick={() => onChange({ ...filter, entryIds: [] })}
            />
          </div>
        )}
        {hasJournalFilter(filter) && (
          <Button
            variant="link"
            size="sm"
            className="ml-auto h-auto rounded-sm p-0 text-xs underline underline-offset-2"
            disabled={disabled}
            onClick={() => onChange(EMPTY_JOURNAL_FILTER)}
          >
            すべて解除
          </Button>
        )}
      </fieldset>
    </section>
  );
}

const filterBoxClass = "inline-flex h-8 items-stretch overflow-hidden rounded-md border text-xs";
const activeFilterBoxClass = "border-primary-active bg-accent text-accent-foreground";

function ClearFilterButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="cursor-pointer border-l border-primary-active px-1.5 transition-colors duration-150 ease-out outline-none hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-disabled-foreground"
    >
      <X aria-hidden className="size-3" />
    </button>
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
  return (
    <div className={cn(filterBoxClass, active ? activeFilterBoxClass : "border-border bg-card")}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          ref={triggerRef}
          disabled={disabled}
          title={active ? `${field.label}：${summary}` : undefined}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1.5 pl-2.5 transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-disabled-foreground",
            active
              ? "pr-1.5 hover:bg-card"
              : "pr-2 hover:bg-secondary data-[state=open]:bg-secondary",
          )}
        >
          {active ? (
            <span>
              {field.label}：
              <b className="inline-block max-w-52 truncate align-bottom">{summary}</b>
            </span>
          ) : (
            field.label
          )}
          <CaretDown aria-hidden className="size-3 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-[min(420px,var(--radix-dropdown-menu-content-available-height))] w-56 overflow-y-auto"
        >
          {groups.length === 0 && (
            <p className="px-2.5 py-1.5 text-xs text-muted-foreground">選べる値がありません</p>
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
                  className="px-2.5 data-[state=checked]:font-normal"
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={() =>
                    onChange(toggleJournalFilterValue(filter, group.key, option.value))
                  }
                >
                  <span
                    title={option.label}
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      option.needsAction && "font-bold text-destructive",
                    )}
                  >
                    {option.label}
                  </span>
                  <span
                    className={cn(
                      "inline-flex shrink-0 gap-2 font-latin text-[11px]",
                      option.needsAction ? "font-bold text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {option.amount !== undefined && (
                      <span>¥{option.amount.toLocaleString("ja-JP")}</span>
                    )}
                    <span>{option.count}</span>
                  </span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {active && (
        <ClearFilterButton
          label={`${field.label}の条件を外す`}
          disabled={disabled}
          onClick={() => {
            onChange(clearJournalFilterValues(filter, keys));
            triggerRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
