"use client";
import "client-only";
import { type ComponentProps, type KeyboardEvent, useId, useMemo, useRef, useState } from "react";
import SankeyChart from "@/client/components/top-page/features/charts/SankeyChart";
import PinchZoom from "@/client/components/ui/PinchZoom";

import type { SankeyData } from "@/types/sankey";

interface CashFlowSectionProps {
  political?: SankeyData | null;
  friendly?: SankeyData | null;
  id?: string;
  chart?: Pick<
    ComponentProps<typeof SankeyChart>,
    "ariaLabel" | "ariaDescription" | "variant" | "spLayout" | "alternatives"
  >;
  emptyMessage?: string;
  pinchHint?: boolean;
  initialDrawIn?: boolean;
}

const TABS = [
  { key: "friendly", label: "詳細の区分" },
  { key: "political", label: "法律上の区分" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default function CashFlowSection({
  political,
  friendly,
  id,
  chart,
  emptyMessage = "サンキー図データが取得できませんでした",
  pinchHint = true,
  initialDrawIn = true,
}: CashFlowSectionProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("friendly");
  const [tabSwitched, setTabSwitched] = useState(false);
  const selectTab = (key: TabKey) => {
    if (key !== activeTab) setTabSwitched(true);
    setActiveTab(key);
  };
  const idPrefix = useId();
  const panelId = `${idPrefix}-panel`;
  const tabId = (key: TabKey) => `${idPrefix}-tab-${key}`;
  const tabRefs = useRef<Partial<Record<TabKey, HTMLButtonElement | null>>>({});

  const currentData = activeTab === "political" ? political : friendly;
  const otherData = activeTab === "political" ? friendly : political;
  const extra = chart?.alternatives;
  const alternatives = useMemo(
    () => [...(otherData ? [otherData] : []), ...(extra ?? [])],
    [otherData, extra],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = TABS.findIndex((tab) => tab.key === activeTab);
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = TABS[(index + step + TABS.length) % TABS.length].key;
    selectTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div id={id} className={id ? "scroll-mt-24 pt-2 -mt-4" : undefined}>
      <div
        role="tablist"
        aria-label="区分の切り替え"
        className="mb-7 flex gap-7 border-b border-[#DCE4E1]"
      >
        {TABS.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              id={tabId(tab.key)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(tab.key)}
              onKeyDown={handleKeyDown}
              className={`tab-underline relative -mb-px h-10 cursor-pointer max-[640px]:h-11 border-b-[3px] border-transparent text-[15px] font-bold ${
                selected ? "text-black" : "text-[#5B6470] hover:text-black"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div id={panelId} role="tabpanel" aria-labelledby={tabId(activeTab)}>
        {currentData ? (
          <PinchZoom hint={pinchHint} hintKey={activeTab}>
            <SankeyChart
              key={activeTab}
              data={currentData}
              {...chart}
              alternatives={alternatives}
              drawIn={initialDrawIn || tabSwitched}
            />
          </PinchZoom>
        ) : (
          <div className="text-gray-500">{emptyMessage}</div>
        )}
      </div>
    </div>
  );
}
