"use client";
import "client-only";
import Link from "next/link";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import AmountSummary from "@/client/components/common/AmountSummary";
import ComingSoonPill from "@/client/components/common/ComingSoonPill";
import YearSegment from "@/client/components/common/YearSegment";
import HomeCardTitleLink from "@/client/components/home/HomeCardTitleLink";
import PoliticianAvatar from "@/client/components/research-fund/PoliticianAvatar";
import CashFlowSection from "@/client/components/top-page/CashFlowSection";
import { useWalletMorph } from "@/client/lib/use-wallet-morph";
import { toggleOpen } from "@/client/lib/wallet-deck";
import type { SankeyData } from "@/types/sankey";

export interface HomeResearchFundMemberYear {
  year: number;
  href: string;
  updatedAt: string;
  periodLabel: string | null;
  kpi: { granted: number; spent: number };
  sankey: { detailed: SankeyData; legal: SankeyData };
}

export interface HomeResearchFundMember {
  slug: string;
  name: string;
  photoUrl: string | null;
  years: HomeResearchFundMemberYear[];
}

export interface HomeResearchFundComingSoonMember {
  slug: string;
  name: string;
  photoUrl: string | null;
  href: string;
  note: string | null;
}

interface Props {
  members: HomeResearchFundMember[];
  comingSoon?: HomeResearchFundComingSoonMember[];
  defaultYear: number;
}

const CHEVRON_PATH = "M9 5l7 7-7 7";

function nonEmpty(sankey: SankeyData): SankeyData | null {
  return sankey.nodes.length > 0 ? sankey : null;
}

function Chevron({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`flex-shrink-0 ${className}`}
    >
      <path d={CHEVRON_PATH} />
    </svg>
  );
}

function yearOf(member: HomeResearchFundMember, year: number): HomeResearchFundMemberYear {
  return member.years.find((item) => item.year === year) ?? member.years[member.years.length - 1];
}

function yearOptionsOf(member: HomeResearchFundMember): { year: number }[] | null {
  return member.years.length > 1 ? member.years.map(({ year }) => ({ year })) : null;
}

function MemberAmountsAndFlow({
  member,
  year,
  layout,
  others,
  drawIn = true,
}: {
  member: HomeResearchFundMember;
  year: HomeResearchFundMemberYear;
  layout: "pc" | "sp";
  others: SankeyData[];
  drawIn?: boolean;
}) {
  return (
    <>
      <AmountSummary
        home={layout === "pc"}
        columns={layout === "sp"}
        items={[
          { label: "支給総額", color: "#2AA693", amount: year.kpi.granted },
          { label: "支出総額", color: "#DC2626", amount: year.kpi.spent },
        ]}
      />
      <CashFlowSection
        key={`${member.slug}-${year.year}`}
        friendly={nonEmpty(year.sankey.detailed)}
        political={nonEmpty(year.sankey.legal)}
        chart={{
          ariaLabel: `${member.name}の調査研究費の使いみちの流れ図`,
          ariaDescription:
            "調査研究費の支給から使いみちへのお金の流れを示すサンキーダイアグラムです。",
          variant: "research-fund-summary",
          spLayout: "columns",
          alternatives: others,
        }}
        emptyMessage="公開中の調査研究費のデータがありません"
        pinchHint={false}
        initialDrawIn={drawIn}
      />
    </>
  );
}

function ReturnNote({ className }: { className: string }) {
  return (
    <p className={`m-0 text-right text-[12px] leading-[1.6] text-[#4B5563] ${className}`}>
      ※年内に使わなかった未使用分は国庫に返還します。
    </p>
  );
}

function MemberDetailButton({
  member,
  year,
}: {
  member: HomeResearchFundMember;
  year: HomeResearchFundMemberYear;
}) {
  return (
    <Link
      href={year.href}
      className="pill-arrow inline-flex h-12 items-center justify-center gap-1 self-stretch whitespace-nowrap rounded-full bg-[#0B0F0E] px-3.5 text-[clamp(12px,3.8vw,15px)] font-extrabold text-white transition-colors hover:bg-[#0F8472] min-[641px]:h-[52px] min-[641px]:min-w-[min(100%,360px)] min-[641px]:gap-1.5 min-[641px]:self-center min-[641px]:px-7 min-[641px]:text-[15px]"
    >
      {member.name}の調研費を詳しく
      <Chevron />
    </Link>
  );
}

function ComingSoonDetailButton({ member }: { member: HomeResearchFundComingSoonMember }) {
  return (
    <Link
      href={member.href}
      className="pill-arrow inline-flex h-12 items-center justify-center gap-1 self-stretch whitespace-nowrap rounded-full bg-[#6B7472] px-3.5 text-[clamp(12px,3.8vw,15px)] font-extrabold text-white transition-colors hover:bg-[#59625F] min-[641px]:h-[52px] min-[641px]:min-w-[min(100%,360px)] min-[641px]:gap-1.5 min-[641px]:self-center min-[641px]:px-7 min-[641px]:text-[15px]"
    >
      {member.name}の調研費を詳しく（準備中）
      <Chevron />
    </Link>
  );
}

function ComingSoonNote({ note }: { note: string | null }) {
  if (!note) return null;
  return (
    <small className="mt-1 block text-[12px] font-medium leading-[1.6] text-[#4B5563] [overflow-wrap:anywhere] [word-break:keep-all]">
      {note}
    </small>
  );
}

function ComingSoonPcDetail({ member }: { member: HomeResearchFundComingSoonMember }) {
  return (
    <>
      <div className="group/hd flex items-center gap-4">
        <PoliticianAvatar
          photoUrl={member.photoUrl}
          alt={`${member.name}の写真`}
          className="h-[72px] w-[72px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
        />
        <div className="flex min-w-0 flex-[0_1_auto] flex-col items-start gap-1">
          <h3 className="m-0 break-keep text-[clamp(22px,2.6vw,32px)] font-black leading-[1.3] tracking-[0.01em] [overflow-wrap:anywhere]">
            <Link
              href={member.href}
              className="text-inherit hover:underline hover:underline-offset-[3px]"
            >
              {member.name}の調研費
            </Link>
          </h3>
          <ComingSoonPill className="h-[22px] text-[12px]" />
        </div>
        <Link
          href={member.href}
          aria-label={`${member.name}の調研費を詳しく見る`}
          className="relative -ml-1.5 flex h-7 w-7 flex-shrink-0 items-center justify-center self-start rounded-md text-[#0B0F0E] transition-[color,translate] duration-300 ease-[cubic-bezier(.2,.7,.1,1)] after:absolute after:-inset-3 after:content-[''] hover:text-[#0F8472] group-has-[h3_a:hover]/hd:text-[#0F8472] motion-safe:hover:translate-x-[3px] motion-safe:group-has-[h3_a:hover]/hd:translate-x-[3px] mt-[clamp(4px,0.6vw,8px)]"
        >
          <Chevron size={18} />
        </Link>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-[16px] px-5 py-10 text-center outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-[#B8C1BE]">
        <b className="text-[17px] font-extrabold leading-[1.5] text-[#0B0F0E]">
          調研費のデータは公開準備中です
        </b>
        <span className="text-[13px] leading-[1.6] text-[#5B6470]">
          準備ができしだい、収支の流れを公開します
        </span>
        <ComingSoonNote note={member.note} />
      </div>
      <ComingSoonDetailButton member={member} />
    </>
  );
}

export default function HomeResearchFundMembers({ members, comingSoon = [], defaultYear }: Props) {
  const [selectedSlug, setSelectedSlug] = useState(members[0].slug);
  const [comingSoonSlug, setComingSoonSlug] = useState<string | null>(null);
  const [pcSwitched, setPcSwitched] = useState(false);
  const [spOpen, setSpOpen] = useState<string[]>(() => [members[0].slug]);
  const [spClosing, setSpClosing] = useState<string[]>([]);
  const [yearBySlug, setYearBySlug] = useState<Record<string, number>>({});
  const selected = members.find((member) => member.slug === selectedSlug) ?? members[0];
  const selectedComingSoon = comingSoon.find((member) => member.slug === comingSoonSlug) ?? null;
  const currentYearOf = (member: HomeResearchFundMember) =>
    yearOf(member, yearBySlug[member.slug] ?? defaultYear);
  const selectYear = (slug: string, year: number) =>
    setYearBySlug((current) => ({ ...current, [slug]: year }));
  const selectedYear = currentYearOf(selected);
  const selectedYearOptions = yearOptionsOf(selected);
  const idPrefix = useId();
  const pcDetailId = `${idPrefix}-detail`;
  const spDetailId = (slug: string) => `${idPrefix}-sp-${slug}`;
  const allSankeys = useMemo(
    () =>
      members.flatMap((member) =>
        member.years.flatMap((year) => [year.sankey.detailed, year.sankey.legal]),
      ),
    [members],
  );

  const spListRef = useRef<HTMLUListElement>(null);
  const walletMorph = useWalletMorph(spListRef);
  const runWalletMorph = walletMorph.run;
  useLayoutEffect(() => {
    runWalletMorph();
  }, [spOpen, runWalletMorph]);

  const toggleOnSp = (slug: string) => {
    const opening = !spOpen.includes(slug);
    const animated = walletMorph.prepare(slug, opening, () =>
      setSpClosing((closing) => closing.filter((item) => item !== slug)),
    );
    setSpOpen((open) => toggleOpen(open, slug));
    if (!opening && animated) setSpClosing((closing) => [...closing, slug]);
  };

  return (
    <>
      <div
        data-reveal
        className="hidden grid-cols-[minmax(196px,1fr)_minmax(0,4.2fr)] items-start gap-x-5 min-[641px]:grid"
      >
        <ul
          aria-label="議員を選ぶ"
          className="sticky top-24 z-[2] m-0 flex list-none flex-col gap-0.5 rounded-[24px] bg-white p-2.5 shadow-[0_1px_2px_rgba(11,15,14,0.04)]"
        >
          {members.map((member) => {
            const pressed = !selectedComingSoon && member.slug === selected.slug;
            return (
              <li key={member.slug}>
                <button
                  type="button"
                  aria-pressed={pressed}
                  aria-controls={pcDetailId}
                  aria-label={`${member.name}の調研費を下に表示`}
                  onClick={() => {
                    if (comingSoonSlug !== null || member.slug !== selectedSlug)
                      setPcSwitched(true);
                    setSelectedSlug(member.slug);
                    setComingSoonSlug(null);
                  }}
                  className={`relative flex w-full cursor-pointer items-center gap-2 rounded-[14px] border-0 px-3 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F8472] ${
                    pressed
                      ? "bg-[#E2F6F3] text-[#0B0F0E] after:absolute after:right-[-37px] after:top-1/2 after:z-[3] after:h-3.5 after:w-3.5 after:-translate-y-1/2 after:rotate-45 after:rounded-[2px] after:bg-white after:content-['']"
                      : "bg-transparent text-[#4B5563] hover:bg-[#F1F6F4]"
                  }`}
                >
                  <PoliticianAvatar
                    photoUrl={member.photoUrl}
                    alt={`${member.name}の写真`}
                    className="h-9 w-9"
                  />
                  <span
                    className={`whitespace-nowrap text-[16px] leading-[1.3] ${pressed ? "font-extrabold" : "font-bold"}`}
                  >
                    {member.name}
                  </span>
                </button>
              </li>
            );
          })}
          {comingSoon.map((member) => {
            const pressed = member.slug === selectedComingSoon?.slug;
            return (
              <li key={member.slug}>
                <button
                  type="button"
                  aria-pressed={pressed}
                  aria-controls={pcDetailId}
                  aria-label={`${member.name}の調研費（準備中）を下に表示`}
                  onClick={() => {
                    if (member.slug !== comingSoonSlug) setPcSwitched(true);
                    setComingSoonSlug(member.slug);
                  }}
                  className={`relative flex w-full cursor-pointer items-center gap-2 rounded-[14px] border-0 px-3 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F8472] ${
                    pressed
                      ? "bg-[#E2F6F3] after:absolute after:right-[-37px] after:top-1/2 after:z-[3] after:h-3.5 after:w-3.5 after:-translate-y-1/2 after:rotate-45 after:rounded-[2px] after:bg-white after:content-['']"
                      : "bg-transparent hover:bg-[#F1F6F4]"
                  }`}
                >
                  <PoliticianAvatar
                    photoUrl={member.photoUrl}
                    alt={`${member.name}の写真`}
                    className="h-9 w-9"
                  />
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className={`whitespace-nowrap text-[16px] leading-[1.3] text-[#8A9391] ${pressed ? "font-extrabold" : "font-bold"}`}
                    >
                      {member.name}
                    </span>
                    <ComingSoonPill className="h-[22px] bg-[#E5E7EB] text-[#4B5563] tracking-normal" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <section
          id={pcDetailId}
          aria-label={`${(selectedComingSoon ?? selected).name}の調研費`}
          aria-live="polite"
          className="flex min-w-0 flex-col gap-6 rounded-[32px] bg-white p-[clamp(24px,3.6vw,48px)] shadow-[0_1px_2px_rgba(11,15,14,0.04)]"
        >
          <div className="relative flex min-w-0 flex-col">
            <div
              className={`flex min-w-0 flex-col gap-6 ${selectedComingSoon ? "invisible" : ""}`}
              inert={selectedComingSoon !== null}
            >
              <div className="flex items-center gap-4">
                <PoliticianAvatar
                  photoUrl={selected.photoUrl}
                  alt={`${selected.name}の写真`}
                  className="h-[72px] w-[72px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                />
                <HomeCardTitleLink
                  href={selectedYear.href}
                  title={`${selected.name}の調研費`}
                  headingLevel="h3"
                  sub={
                    selectedYear.periodLabel && (
                      <span className="text-[14px] font-bold text-[#238778]">
                        {selectedYear.periodLabel}
                      </span>
                    )
                  }
                />
                {selectedYearOptions && (
                  <div className="ml-auto flex-shrink-0 self-start">
                    <YearSegment
                      years={selectedYearOptions}
                      currentYear={selectedYear.year}
                      onSelect={(year) => {
                        if (year !== selectedYear.year) setPcSwitched(true);
                        selectYear(selected.slug, year);
                      }}
                      tone="plain"
                    />
                  </div>
                )}
              </div>

              <div className="@container flex flex-col gap-6">
                <MemberAmountsAndFlow
                  member={selected}
                  year={selectedYear}
                  layout="pc"
                  others={allSankeys}
                  drawIn={!pcSwitched}
                />
                <ReturnNote className="-mt-2" />
                {selectedYear.updatedAt && (
                  <div className="flex justify-end min-[1101px]:@min-[720px]:pointer-events-none min-[1101px]:@min-[720px]:-mb-[76px] min-[1101px]:@min-[720px]:h-[52px] min-[1101px]:@min-[720px]:items-center">
                    <span className="whitespace-nowrap text-[12px] font-medium leading-none text-[#5B6470] tabular-nums">
                      {selectedYear.updatedAt}
                    </span>
                  </div>
                )}
                <MemberDetailButton member={selected} year={selectedYear} />
              </div>
            </div>
            {selectedComingSoon && (
              <div className="absolute inset-0 flex flex-col gap-6">
                <ComingSoonPcDetail member={selectedComingSoon} />
              </div>
            )}
          </div>
        </section>
      </div>

      <ul
        ref={spListRef}
        data-reveal
        aria-label="議員を選ぶ"
        className="m-0 flex list-none flex-col p-0 pb-1 pt-1.5 min-[641px]:hidden"
      >
        {members.map((member, index) => {
          const open = spOpen.includes(member.slug);
          const closing = !open && spClosing.includes(member.slug);
          const afterOpen = index > 0 && spOpen.includes(members[index - 1].slug);
          const isLast = index === members.length - 1 && comingSoon.length === 0;
          const year = currentYearOf(member);
          const yearOptions = yearOptionsOf(member);
          return (
            <li key={member.slug} className="flex flex-col">
              <div
                data-wallet-card={member.slug}
                data-on={open}
                className={`mist-surface mist-member-${index % 4} mist-wallet-card relative z-[2] flex w-[calc((100%-40px)*1.071*1.04)] items-start gap-3 self-center text-[#0A1A17] ${
                  afterOpen ? "mt-[18px]" : index > 0 ? "-mt-[30px]" : ""
                } ${
                  open
                    ? "aspect-[1.9825] rounded-[20px] py-[18px] pl-[18px] pr-[66px]"
                    : `${isLast ? "min-h-[62px]" : "min-h-[92px]"} rounded-[18px] px-4 pt-3.5`
                }`}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={spDetailId(member.slug)}
                  aria-label={`${member.name}の調研費`}
                  onClick={() => toggleOnSp(member.slug)}
                  className="absolute inset-0 z-[1] cursor-pointer rounded-[inherit] border-0 bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-5px] focus-visible:outline-[#0A1A17]"
                />
                <PoliticianAvatar
                  photoUrl={member.photoUrl}
                  alt={`${member.name}の写真`}
                  className={`shadow-[0_0_0_2px_rgba(255,255,255,0.95),0_4px_10px_-4px_rgba(10,60,52,0.35)] ${
                    open ? "h-11 w-11" : "h-[34px] w-[34px]"
                  }`}
                />
                <span
                  className={`flex min-w-0 flex-1 flex-col justify-center gap-[5px] ${open ? "h-11" : "h-[34px]"}`}
                >
                  <span
                    className={`truncate font-extrabold leading-none tracking-[0.04em] ${open ? "text-[20px]" : "text-[16px]"}`}
                  >
                    {member.name}
                  </span>
                  {open && (
                    <span className="truncate text-[12px] font-bold leading-[1.4] tracking-[0.08em] text-[#0A1A17]/80">
                      調研費・{year.periodLabel ?? "準備中"}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute flex items-center justify-center rounded-full bg-white/50 text-[#0A1A17] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_0_0_1px_rgba(255,255,255,0.55),0_2px_6px_-2px_rgba(10,60,52,0.25)] backdrop-blur-[10px] ${
                    open
                      ? "right-4 top-[21px] h-[38px] w-[38px]"
                      : "right-3.5 top-3.5 h-[34px] w-[34px]"
                  }`}
                >
                  <Chevron
                    size={open ? 20 : 14}
                    className={`transition-transform duration-[450ms] ${open ? "-rotate-90" : "rotate-90"}`}
                  />
                </span>
                {open && (
                  <>
                    {yearOptions ? (
                      <span className="absolute bottom-3.5 left-4 z-[2] flex">
                        <YearSegment
                          years={yearOptions}
                          currentYear={year.year}
                          onSelect={(picked) => selectYear(member.slug, picked)}
                        />
                      </span>
                    ) : (
                      <span className="absolute bottom-3.5 left-5 z-[2] flex h-10 cursor-default items-center text-[14px] font-bold leading-none tabular-nums text-[#0A1A17]/80">
                        {year.year}年
                      </span>
                    )}
                    <span className="absolute bottom-2.5 right-8 z-[2] flex">
                      <Link
                        href={year.href}
                        aria-label={`${member.name}の調研費を詳しく見る`}
                        className="more-link"
                      >
                        詳しく見る
                      </Link>
                    </span>
                  </>
                )}
              </div>
              {(open || closing) && (
                <div
                  id={spDetailId(member.slug)}
                  data-wallet-sheet={member.slug}
                  aria-hidden={closing || undefined}
                  inert={closing || undefined}
                  className={`${open ? "wallet-sheet-in " : ""}relative z-[1] mt-[calc(18px_-_(100%_-_40px)_*_1.071_*_1.04_/_1.9825)] flex flex-col gap-[22px] rounded-[24px] bg-white px-4 pb-5 pt-[calc((100%_-_40px)_*_1.071_*_1.04_/_1.9825_+_8px)] shadow-[0_0_0_1px_#DCE4E1,0_30px_50px_-34px_rgba(10,60,52,0.35)]`}
                >
                  <MemberAmountsAndFlow
                    member={member}
                    year={year}
                    layout="sp"
                    others={allSankeys}
                  />
                  <ReturnNote className="-mt-1.5" />
                  {year.updatedAt && (
                    <span className="-mt-1.5 self-end text-[12px] font-bold leading-none text-[#4B5563] tabular-nums">
                      {year.updatedAt}
                    </span>
                  )}
                  <MemberDetailButton member={member} year={year} />
                </div>
              )}
            </li>
          );
        })}
        {comingSoon.map((member, comingSoonIndex) => {
          const open = spOpen.includes(member.slug);
          const closing = !open && spClosing.includes(member.slug);
          const previousSlug =
            comingSoonIndex === 0
              ? members[members.length - 1].slug
              : comingSoon[comingSoonIndex - 1].slug;
          const afterOpen = spOpen.includes(previousSlug);
          const isLast = comingSoonIndex === comingSoon.length - 1;
          return (
            <li key={member.slug} className="flex flex-col">
              <div
                data-wallet-card={member.slug}
                data-on={open}
                className={`relative z-[2] flex w-[calc((100%-40px)*1.071*1.04)] items-start gap-3 self-center bg-[linear-gradient(104deg,#AEB8B5_0%,#C9D1CE_58%,#E4E9E7_128%)] text-[#3F4A4F] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_-10px_22px_-12px_rgba(4,32,28,0.35)] ${
                  afterOpen ? "mt-[18px]" : "-mt-[30px]"
                } ${
                  open
                    ? "aspect-[1.9825] rounded-[20px] py-[18px] pl-[18px] pr-[66px]"
                    : `${isLast ? "min-h-[62px]" : "min-h-[92px]"} rounded-[18px] pl-4 pr-[60px] pt-3.5`
                }`}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={spDetailId(member.slug)}
                  aria-label={`${member.name}の調研費（準備中）`}
                  onClick={() => toggleOnSp(member.slug)}
                  className="absolute inset-0 z-[1] cursor-pointer rounded-[inherit] border-0 bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-5px] focus-visible:outline-[#0A1A17]"
                />
                <PoliticianAvatar
                  photoUrl={member.photoUrl}
                  alt={`${member.name}の写真`}
                  className={`shadow-[0_0_0_2px_rgba(255,255,255,0.8)] ${open ? "h-11 w-11" : "h-[34px] w-[34px]"}`}
                />
                <span className="flex min-w-0 flex-1 flex-col justify-center gap-[5px]">
                  <span className={`flex min-w-0 items-center gap-2 ${open ? "h-11" : "h-[34px]"}`}>
                    <span
                      className={`min-w-0 truncate font-extrabold leading-none tracking-[0.04em] text-[#76807E] ${open ? "text-[20px]" : "text-[16px]"}`}
                    >
                      {member.name}
                    </span>
                    <ComingSoonPill className="h-[22px] bg-white/75 px-[9px] font-extrabold tracking-normal text-[#3F4A4F]" />
                  </span>
                  {open && (
                    <span className="truncate text-[12px] font-bold leading-[1.4] tracking-[0.08em] text-[rgba(63,74,79,0.7)]">
                      調研費・準備中
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute flex items-center justify-center rounded-full bg-white/50 text-[#0A1A17] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_0_0_1px_rgba(255,255,255,0.55),0_2px_6px_-2px_rgba(10,60,52,0.25)] backdrop-blur-[10px] ${
                    open
                      ? "right-4 top-[21px] h-[38px] w-[38px]"
                      : "right-3.5 top-3.5 h-[34px] w-[34px]"
                  }`}
                >
                  <Chevron
                    size={open ? 20 : 14}
                    className={`transition-transform duration-[450ms] ${open ? "-rotate-90" : "rotate-90"}`}
                  />
                </span>
              </div>
              {(open || closing) && (
                <div
                  id={spDetailId(member.slug)}
                  data-wallet-sheet={member.slug}
                  aria-hidden={closing || undefined}
                  inert={closing || undefined}
                  className={`${open ? "wallet-sheet-in " : ""}relative z-[1] mt-[calc(18px_-_(100%_-_40px)_*_1.071_*_1.04_/_1.9825)] flex flex-col gap-[22px] rounded-[24px] bg-white px-4 pb-5 pt-[calc((100%_-_40px)_*_1.071_*_1.04_/_1.9825_+_8px)] shadow-[0_0_0_1px_#DCE4E1,0_30px_50px_-34px_rgba(10,60,52,0.35)]`}
                >
                  <p className="m-0 rounded-[12px] px-3 py-6 text-center text-[14px] font-bold text-[#5B6470] outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-[#B8C1BE]">
                    調研費のデータは公開準備中です
                    <ComingSoonNote note={member.note} />
                  </p>
                  <ComingSoonDetailButton member={member} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
