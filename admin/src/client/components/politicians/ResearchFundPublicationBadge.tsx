import { cn } from "@/client/lib";

const BADGE_CLASS_NAME =
  "inline-block rounded-full border-[1.5px] px-3 py-[3px] text-[11px] font-bold leading-none whitespace-nowrap";
const NOT_PUBLIC_CLASS_NAME = "border-subtle-foreground bg-secondary text-muted-foreground";

export function ResearchFundPublicationBadge({
  isResearchFundPublic,
  researchFundComingSoonNote,
}: {
  isResearchFundPublic: boolean;
  researchFundComingSoonNote: string | null;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span
        className={cn(
          BADGE_CLASS_NAME,
          isResearchFundPublic
            ? "border-primary-active bg-accent text-primary-active"
            : NOT_PUBLIC_CLASS_NAME,
        )}
      >
        {isResearchFundPublic ? "公開中" : "非公開"}
      </span>
      {!isResearchFundPublic && researchFundComingSoonNote !== null && (
        <span className={cn(BADGE_CLASS_NAME, NOT_PUBLIC_CLASS_NAME)}>準備中として表示</span>
      )}
    </span>
  );
}
