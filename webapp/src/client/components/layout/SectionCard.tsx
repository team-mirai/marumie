import type { ReactNode } from "react";
import RevealHeadingText from "@/client/components/common/RevealHeadingText";

interface SectionCardProps {
  id: string;
  iconSrc: string;
  iconLabel: string;
  eyebrow: string;
  title: string;
  updatedAt: string;
  updatedAtNote?: string;
  headingLevel?: "h1" | "h2";
  revealHeading?: boolean;
  children: ReactNode;
}

export default function SectionCard({
  id,
  iconSrc,
  iconLabel,
  eyebrow,
  title,
  updatedAt,
  updatedAtNote,
  headingLevel = "h2",
  revealHeading = true,
  children,
}: SectionCardProps) {
  const Heading = headingLevel;
  const bottomNote = [updatedAtNote, updatedAt].filter((text) => text).join("　");

  return (
    <section
      id={id}
      data-reveal
      className="flex scroll-mt-[100px] flex-col gap-8 rounded-[32px] bg-white px-[18px] py-7 min-[641px]:p-[clamp(28px,4.4vw,64px)]"
    >
      <div className="flex min-w-0 items-center gap-4">
        <span className="flex h-[52px] w-[52px] flex-shrink-0 items-center justify-center rounded-[14px] bg-[#E2F6F3]">
          <span
            role="img"
            aria-label={iconLabel}
            className="h-[26px] w-[26px] bg-[#0F8472]"
            style={{
              mask: `url(${iconSrc}) center/contain no-repeat`,
              WebkitMask: `url(${iconSrc}) center/contain no-repeat`,
            }}
          />
        </span>
        <div className="flex min-w-0 flex-auto flex-col gap-0.5">
          <span className="text-[13px] font-bold leading-[1.4] tracking-[0.04em] text-[#238778]">
            {eyebrow}
          </span>
          <Heading
            data-reveal={revealHeading ? "mask" : undefined}
            className="m-0 break-keep text-[clamp(24px,2.8vw,36px)] font-black leading-[1.22] tracking-[0.01em] text-black [overflow-wrap:anywhere]"
          >
            {revealHeading ? <RevealHeadingText>{title}</RevealHeadingText> : title}
          </Heading>
        </div>
      </div>

      {children}

      {bottomNote && (
        <div className="-mt-4 text-right text-[12px] leading-[1.33] tabular-nums text-[#6B7280]">
          {bottomNote}
        </div>
      )}
    </section>
  );
}
