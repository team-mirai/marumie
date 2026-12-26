import {
  type CategoryPillSource,
  resolveCategoryPill,
  resolveCategoryPillByKey,
} from "@/client/lib";

type CategoryPillProps =
  | { transaction: CategoryPillSource; categoryKey?: never }
  | { categoryKey: string; transaction?: never };

export function CategoryPill(props: CategoryPillProps) {
  const pill =
    props.transaction !== undefined
      ? resolveCategoryPill(props.transaction)
      : resolveCategoryPillByKey(props.categoryKey);

  return (
    <span
      className="inline-block rounded-full border px-3 py-0.5 text-xs font-medium leading-[1.67] whitespace-nowrap"
      style={{
        backgroundColor: pill.bgColor,
        borderColor: pill.borderColor,
        color: pill.fontColor,
      }}
    >
      {pill.label}
    </span>
  );
}
