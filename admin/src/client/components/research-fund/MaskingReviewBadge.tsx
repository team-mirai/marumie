import { Check } from "@phosphor-icons/react/dist/ssr";
import { cn, MASKING_REVIEW_STATE_LABELS } from "@/client/lib";
import type { MaskingReviewState } from "@/server/contexts/research-fund/domain/models/masking-review";

const STATE_STYLES: Record<Exclude<MaskingReviewState, "confirmed">, string> = {
  unconfirmed: "border-border bg-card font-bold text-foreground",
  revising: "border-ring text-accent-foreground",
  pending: "border-border-soft text-muted-foreground",
  running: "border-ring text-accent-foreground",
  failed: "border-destructive bg-destructive text-white",
};

export function MaskingReviewBadge({
  state,
  className,
}: {
  state: MaskingReviewState;
  className?: string;
}) {
  if (state === "confirmed")
    return (
      <span
        className={cn("inline-flex items-center gap-1 font-bold text-primary-active", className)}
      >
        <Check aria-hidden weight="bold" className="size-3.5" />
        {MASKING_REVIEW_STATE_LABELS.confirmed}
      </span>
    );
  return (
    <span
      className={cn(
        "inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        STATE_STYLES[state],
        className,
      )}
    >
      {MASKING_REVIEW_STATE_LABELS[state]}
    </span>
  );
}

export function MaskingReviewCellMark({ state }: { state: MaskingReviewState }) {
  if (state === "confirmed")
    return <Check aria-hidden weight="bold" className="size-4 text-primary-active" />;
  return (
    <>
      <MaskingReviewBadge
        state={state}
        className="px-1.5 py-0 text-[10.5px] leading-4 xl:max-[1440px]:hidden"
      />
      <span
        aria-hidden
        className={cn(
          "hidden rounded-full border-2 xl:max-[1440px]:inline-block",
          state === "unconfirmed" ? "size-3" : "size-2.5",
          STATE_STYLES[state],
        )}
      />
    </>
  );
}
