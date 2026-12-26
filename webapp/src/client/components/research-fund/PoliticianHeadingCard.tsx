import ComingSoonPill from "@/client/components/common/ComingSoonPill";
import YearSegment from "@/client/components/common/YearSegment";
import PoliticianCardSwitcher from "@/client/components/research-fund/PoliticianCardSwitcher";
import PoliticianAvatar from "@/client/components/research-fund/PoliticianAvatar";
import PoliticianSnsLinks from "@/client/components/research-fund/PoliticianSnsLinks";
import type { PoliticianNav } from "@/client/lib/politician-nav";
import type { ResearchFundPoliticianProfileView } from "@/server/contexts/research-fund/domain/models/research-fund-page";

interface PoliticianNavLink {
  slug: string;
  name: string;
  href: string;
}

interface Props {
  politician: ResearchFundPoliticianProfileView;
  photoUrl: string | null;
  years: { year: number; href: string }[];
  currentYear: number;
  periodLabel: string | null;
  nav: PoliticianNav<PoliticianNavLink> | null;
  comingSoon?: boolean;
}

function spYearOptions(years: Props["years"]) {
  const hrefByYear = new Map(years.map(({ year, href }) => [year, href]));
  const sorted = years.map(({ year }) => year).sort((a, b) => a - b);
  const options = [];
  for (let year = sorted[0]; year <= sorted[sorted.length - 1]; year++) {
    const href = hrefByYear.get(year);
    options.push(
      href
        ? { year, href }
        : { year, href: null, unavailableReason: `${year}年分の調研費はありません` },
    );
  }
  return options;
}

export default function PoliticianHeadingCard({
  politician,
  photoUrl,
  years,
  currentYear,
  periodLabel,
  nav,
  comingSoon = false,
}: Props) {
  const photoAlt = `${politician.name}の写真`;
  const period = periodLabel ?? `${currentYear}年`;
  const hasYearSwitch = years.length > 1;
  const currentIndex = nav?.members.findIndex((member) => member.current) ?? -1;

  const pcCard = (
    <div className="hidden items-center gap-5 rounded-[32px] bg-white px-8 py-7 min-[641px]:flex">
      <PoliticianAvatar photoUrl={photoUrl} alt={photoAlt} className="h-[88px] w-[88px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[30px] font-black leading-[1.25] tracking-[0.01em] text-black">
          {politician.name}の調研費
        </span>
        {comingSoon ? (
          <span>
            <ComingSoonPill className="h-[22px] text-[12px]" />
          </span>
        ) : (
          <span className="text-[14px] font-bold tracking-[0.02em] text-[#238778]">{period}</span>
        )}
        <PoliticianSnsLinks
          name={politician.name}
          profileUrl={politician.profileUrl}
          websiteUrl={politician.websiteUrl}
          snsUrls={politician.snsUrls}
        />
      </div>
      {hasYearSwitch && (
        <div className="flex-shrink-0">
          <YearSegment years={years} currentYear={currentYear} tone="plain" />
        </div>
      )}
    </div>
  );

  const spCard = (
    <div className="mist-surface mx-auto mb-1 grid aspect-[1.9825] w-[calc((100%-40px)*1.071*1.04)] grid-cols-[auto_minmax(0,1fr)] grid-rows-[auto_1fr_auto] items-center gap-x-[11px] gap-y-0 rounded-[20px] pb-3.5 pl-4 pr-3.5 pt-4 min-[641px]:hidden">
      <PoliticianAvatar
        photoUrl={photoUrl}
        alt={photoAlt}
        className="politician-switch-avatar col-start-1 row-start-1 h-[46px] w-[46px] shadow-[0_0_0_2px_rgba(255,255,255,0.95),0_4px_10px_-4px_rgba(10,60,52,0.35)]"
      />
      <span className="politician-switch-text col-start-2 row-start-1 flex min-w-0 flex-col gap-1">
        <span className="text-[18px] font-black leading-[1.3] tracking-[0.01em] [overflow-wrap:anywhere] [word-break:keep-all]">
          {politician.name}
        </span>
        <span className="text-[13px] font-bold text-[#0A1A17]/80">
          調研費・{comingSoon ? "準備中" : period}
        </span>
      </span>
      <div className="col-span-full row-start-3 self-end justify-self-start">
        {comingSoon ? null : hasYearSwitch ? (
          <YearSegment years={spYearOptions(years)} currentYear={currentYear} />
        ) : (
          <span className="flex h-10 items-center pl-1 text-[14px] font-bold leading-none tabular-nums text-[#0A1A17]/80">
            {currentYear}年
          </span>
        )}
      </div>
    </div>
  );

  return (
    <PoliticianCardSwitcher
      currentSlug={politician.slug}
      nav={
        nav && {
          prev: { slug: nav.prev.slug, name: nav.prev.name, href: nav.prev.href },
          next: { slug: nav.next.slug, name: nav.next.name, href: nav.next.href },
          dots: nav.members.map((member) => ({ slug: member.slug })),
        }
      }
      pcCard={pcCard}
      spCard={spCard}
      position={
        currentIndex !== -1 && (
          <span className="ml-2.5 text-[12px] font-bold leading-none tabular-nums text-[#4B5563]">
            <span aria-hidden="true">
              {currentIndex + 1} / {nav?.members.length}
            </span>
            <span className="sr-only">
              議員{nav?.members.length}人のうち{currentIndex + 1}人目
            </span>
          </span>
        )
      }
    />
  );
}
