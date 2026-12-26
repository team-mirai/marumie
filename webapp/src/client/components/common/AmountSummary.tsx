import CountUpNumber from "@/client/components/common/CountUpNumber";
import AccessibleFormattedAmount from "@/client/components/top-page/features/financial-summary/AccessibleFormattedAmount";
import { formatAmount } from "@/client/lib/financial-calculator";

interface AmountSummaryItem {
  label: string;
  color: string;
  amount: number | null;
}

interface AmountSummaryProps {
  items: AmountSummaryItem[];
  size?: "default" | "compact";
  home?: boolean;
  darkTopRule?: boolean;
  columns?: boolean;
}

const DARK_TOP_RULE_CLASS = "min-[641px]:border-t-black";

const HOME_CLASSES = {
  cell: "max-[600px]:flex-row max-[600px]:items-baseline max-[600px]:justify-between max-[600px]:gap-3 max-[600px]:py-3.5",
  amount: "max-[600px]:ml-auto max-[600px]:text-right",
  number: "max-[600px]:text-[26px]",
} as const;

const COLUMNS_CLASSES = {
  list: "grid-cols-2",
  cell: "pr-4",
  divider: "border-l border-[#DCE4E1] pl-4",
  number: "font-num text-[26px] font-bold leading-none tracking-[-0.02em] tabular-nums",
} as const;

const SIZE_CLASSES = {
  default: {
    cell: "min-[601px]:pr-5",
    divider: "min-[601px]:pl-5",
    label: "text-[14px]",
    visual: "flex items-baseline gap-0.5",
    number:
      "font-num text-[28px] font-bold leading-none tracking-[-0.02em] tabular-nums min-[601px]:text-[clamp(28px,3.4vw,44px)]",
    unit: "text-[15px]",
    unavailable: "text-[15px]",
  },
  compact: {
    cell: "min-[601px]:pr-3",
    divider: "min-[601px]:pl-3",
    label: "text-[13px]",
    visual: "flex flex-wrap items-baseline gap-0.5",
    number:
      "font-num text-[clamp(17px,1.7vw,22px)] font-bold leading-[1.1] tracking-[-0.01em] tabular-nums",
    unit: "text-[13px]",
    unavailable: "whitespace-normal text-[13px]",
  },
} as const;

export default function AmountSummary({
  items,
  size = "default",
  home = false,
  darkTopRule = false,
  columns = false,
}: AmountSummaryProps) {
  const classes = SIZE_CLASSES[size];
  const numberClass = columns
    ? COLUMNS_CLASSES.number
    : home
      ? `${classes.number} ${HOME_CLASSES.number}`
      : classes.number;
  const listClass = columns
    ? COLUMNS_CLASSES.list
    : `grid-cols-1 ${items.length === 2 ? "min-[601px]:grid-cols-2" : "min-[601px]:grid-cols-3"}`;
  const cellClass = (index: number) => {
    if (columns)
      return `gap-2 py-3.5 ${index > 0 ? COLUMNS_CLASSES.divider : COLUMNS_CLASSES.cell}`;
    return `gap-2.5 py-3 min-[601px]:py-[19px] ${classes.cell} ${home ? HOME_CLASSES.cell : ""} ${
      index > 0
        ? `border-t border-[#DCE4E1] min-[601px]:border-t-0 min-[601px]:border-l ${classes.divider}`
        : ""
    }`;
  };
  return (
    <dl
      className={`grid border-y border-[#DCE4E1] ${listClass} ${home || darkTopRule ? DARK_TOP_RULE_CLASS : ""}`}
    >
      {items.map((item, index) => {
        const amount = item.amount === null ? null : formatAmount(item.amount);
        return (
          <div key={item.label} className={`flex min-w-0 flex-col ${cellClass(index)}`}>
            <dt className={`flex items-center gap-2 font-extrabold ${classes.label}`}>
              <i
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-[3px]"
                style={{ background: item.color }}
              />
              {item.label}
            </dt>
            <dd className={`whitespace-nowrap ${home && !columns ? HOME_CLASSES.amount : ""}`}>
              {amount === null ? (
                <span className={`font-bold text-[#6B7280] ${classes.unavailable}`}>
                  取得できませんでした
                </span>
              ) : (
                <AccessibleFormattedAmount amount={amount} visualClassName={classes.visual}>
                  <CountUpNumber
                    value={amount.main}
                    amountKey={String(item.amount)}
                    className={numberClass}
                  />
                  {amount.secondary && (
                    <em
                      className={`ml-0.5 mr-1 font-extrabold not-italic text-[#4B5563] ${classes.unit}`}
                    >
                      {amount.secondary}
                    </em>
                  )}
                  <CountUpNumber
                    value={amount.tertiary}
                    amountKey={String(item.amount)}
                    className={numberClass}
                  />
                  <em className={`ml-0.5 font-extrabold not-italic text-[#4B5563] ${classes.unit}`}>
                    {amount.unit}
                  </em>
                </AccessibleFormattedAmount>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
