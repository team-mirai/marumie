import { TRANSACTION_SORT_TABS, type TransactionSort } from "@/client/lib/transaction-sort";

interface Props {
  current: TransactionSort;
  onChange: (sort: TransactionSort) => void;
  className?: string;
}

export default function TransactionSortTabs({ current, onChange, className = "" }: Props) {
  return (
    <fieldset
      className={`m-0 flex min-w-0 justify-between gap-1.5 max-[374px]:gap-1 border-0 border-b border-solid border-[#DCE4E1] p-0 min-[641px]:hidden ${className}`}
    >
      <legend className="sr-only">並び順</legend>
      {TRANSACTION_SORT_TABS.map((tab) => {
        const selected = current === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(tab.id)}
            className={`tab-underline relative -mb-px h-11 flex-none cursor-pointer touch-manipulation whitespace-nowrap border-b-[3px] border-transparent p-0 text-[15px] max-[374px]:text-[14px] leading-none font-bold ${
              selected ? "text-black" : "text-[#5B6470]"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </fieldset>
  );
}
