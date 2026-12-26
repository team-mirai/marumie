import "server-only";
import type { ReactNode } from "react";
import DataNotesSection, { type DataNote } from "@/client/components/common/DataNotesSection";
import GradientMessageCard from "@/client/components/common/GradientMessageCard";
import NewTabMark from "@/client/components/common/NewTabMark";
import OpenSourceAdoptionSection from "@/client/components/common/OpenSourceAdoptionSection";
import SiteLinkCards from "@/client/components/common/SiteLinkCards";

const RESEARCH_FUND_LAUNCH_NOTE_URL = "https://note.com/team_mirai_jp/n/na4db4abee5c8";

interface SiteBottomBlockProps {
  dataNotes?: DataNote[];
  notesVariant?: "page" | "home" | "member";
  band?: ReactNode | null;
  layout?: "default" | "home";
  currentHref?: string;
}

export default function SiteBottomBlock({
  dataNotes,
  notesVariant,
  band,
  layout = "default",
  currentHref,
}: SiteBottomBlockProps) {
  const isHome = layout === "home";
  return (
    <>
      {band === undefined ? (
        <GradientMessageCard
          className={isHome ? "-mt-3 min-[641px]:-mt-4" : ""}
          layout={layout}
          title="少しずつ進んでいますがまだまだです。今後も改善を続けます"
          emoji="🏃🏃‍♀️"
        >
          新たに議員の調研費の公開を開始しました。政治資金の徹底的な透明化に向けて、国民の皆さまとともに着実に歩んでまいります。詳しくは
          <a
            href={RESEARCH_FUND_LAUNCH_NOTE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-gray-800 underline"
          >
            こちらのnote
            <NewTabMark />
          </a>
          をお読みください。
        </GradientMessageCard>
      ) : (
        band
      )}
      <OpenSourceAdoptionSection />
      <SiteLinkCards staggerReveal={isHome} currentHref={currentHref} />
      <DataNotesSection notes={dataNotes} variant={notesVariant} />
    </>
  );
}
