import Link from "next/link";
import ResearchFundCategoryInfoPill from "@/client/components/research-fund/ResearchFundCategoryInfoPill";
import type { ResearchFundCategoryView } from "@/server/contexts/research-fund/domain/models/research-fund-page";

const PILL_CLASS =
  "inline-flex items-center whitespace-nowrap rounded-full border bg-white px-3 py-px text-xs font-medium leading-5";

const LINK_CLASS = "cursor-pointer hover:underline";

export default function ResearchFundCategoryPill({
  category,
  href,
}: {
  category: ResearchFundCategoryView;
  href?: string;
}) {
  const parenIndex = category.label.indexOf("（");
  const main = parenIndex < 0 ? category.label : category.label.slice(0, parenIndex);
  const sub = parenIndex < 0 ? "" : category.label.slice(parenIndex);
  const style = { borderColor: category.color, color: category.color };
  const label = (
    <>
      {main}
      {sub && <span className="text-[10px]">{sub}</span>}
    </>
  );

  if (category.description) {
    return (
      <ResearchFundCategoryInfoPill
        label={category.label}
        description={category.description}
        className={PILL_CLASS}
        style={style}
      >
        {href ? (
          <Link href={href} className={LINK_CLASS}>
            {label}
          </Link>
        ) : (
          label
        )}
      </ResearchFundCategoryInfoPill>
    );
  }

  if (href) {
    return (
      <Link href={href} className={`${PILL_CLASS} ${LINK_CLASS}`} style={style}>
        {label}
      </Link>
    );
  }

  return (
    <span className={PILL_CLASS} style={style}>
      {label}
    </span>
  );
}
