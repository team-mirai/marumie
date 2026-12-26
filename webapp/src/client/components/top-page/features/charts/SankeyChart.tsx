"use client";
import "client-only";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { useInView } from "@/client/lib/use-in-view";
import { toSankeyFlow } from "@/client/lib/sankey-flow";
import { layoutSankey, type SankeyLayoutOptions } from "@/client/lib/sankey-layout";
import { layoutSankeySp, type SankeySpLayoutOptions } from "@/client/lib/sankey-layout-sp";
import { type SankeyData, SANKEY_UNUSED_LABEL } from "@/types/sankey";

type SankeyVariant = "political-fund" | "research-fund" | "research-fund-summary";

const RESEARCH_FUND_TITLES = { inTitle: "支給", outTitle: "支出・未使用" };

const VARIANTS: Record<
  SankeyVariant,
  {
    flow: Parameters<typeof toSankeyFlow>[1];
    layout: SankeyLayoutOptions;
    sp: SankeySpLayoutOptions;
  }
> = {
  "political-fund": {
    flow: {},
    layout: { inTitle: "収入", outTitle: "支出・残高" },
    sp: { inTitle: "収入", outTitle: "支出・残高" },
  },
  "research-fund": {
    flow: { balanceLabel: SANKEY_UNUSED_LABEL, groupExpensesAs: "支出" },
    layout: RESEARCH_FUND_TITLES,
    sp: RESEARCH_FUND_TITLES,
  },
  "research-fund-summary": {
    flow: { balanceLabel: SANKEY_UNUSED_LABEL },
    layout: { ...RESEARCH_FUND_TITLES, inline: true, hubScale: 1.25, narrowIn: true },
    sp: { ...RESEARCH_FUND_TITLES, heightScale: 0.75 },
  },
};

type SankeySpLayout = "tall" | "columns";

// why: ブラウザのズームで幅が 640.5px のような小数になるので、max-width: 640px では CSS の min-[641px] とのすき間ができる
const SP_QUERY = "(width < 641px)";

function subscribeSp(onChange: () => void) {
  const media = window.matchMedia(SP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useIsSp() {
  return useSyncExternalStore(
    subscribeSp,
    () => window.matchMedia(SP_QUERY).matches,
    () => false,
  );
}

const HALO = {
  stroke: "#fff",
  strokeLinejoin: "round",
  paintOrder: "stroke",
} as const;
const NUMERIC_STYLE = { fontVariantNumeric: "tabular-nums" } as const;
// why: Noto Sans JP の太字（800）は、ヒラギノの太字（W6）よりかなり太く見える
const FONT_STYLE = {
  fontFamily:
    '"Hiragino Kaku Gothic ProN", var(--font-noto-sans-jp), "Noto Sans JP", system-ui, sans-serif',
} as const;

interface SankeyChartProps {
  data: SankeyData;
  variant?: SankeyVariant;
  ariaLabel?: string;
  ariaDescription?: string;
  spLayout?: SankeySpLayout;
  alternatives?: SankeyData[];
  drawIn?: boolean;
}

export default function SankeyChart({
  data,
  variant = "political-fund",
  ariaLabel = "政治資金の収支フロー図",
  ariaDescription = "政治資金の収入から支出へのお金の流れを示すサンキーダイアグラムです。",
  spLayout = "tall",
  alternatives,
  drawIn = true,
}: SankeyChartProps) {
  const descriptionId = useId();
  const isSp = useIsSp();
  const { ref, inView } = useInView<HTMLDivElement>();
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const hot = hovered ?? focused;

  const layout = useMemo(() => {
    const config = VARIANTS[variant];
    const flow = toSankeyFlow(data, config.flow);
    if (flow.incomes.length === 0 && flow.expenses.length === 0 && !flow.balance) return null;
    const others = (alternatives ?? []).map((alt) => toSankeyFlow(alt, config.flow));
    if (isSp && spLayout === "columns") return layoutSankeySp(flow, config.sp, others);
    return layoutSankey(flow, { ...config.layout, tall: isSp }, others);
  }, [data, variant, isSp, spLayout, alternatives]);

  if (!layout) {
    return (
      <div className="flex h-[300px] items-center justify-center text-sm text-[#6B7280]">
        データがありません
      </div>
    );
  }

  const isHot = (keys: string[]) => hot !== null && keys.includes(hot);
  const hover = (key: string) => ({
    onMouseEnter: () => setHovered(key),
    onMouseLeave: () => setHovered(null),
  });
  const hotClass = (keys: string[]) => (isHot(keys) ? " is-hot" : "");

  return (
    <div ref={ref} className={`sankey-chart${inView || !drawIn ? " is-in" : ""}`}>
      {/* biome-ignore lint/a11y/useSemanticElements: SVG の中では fieldset を使えないので、図全体を role="group" でまとめる */}
      <svg
        viewBox={`${layout.x} 0 ${layout.width} ${layout.height}`}
        className={`block h-auto w-full overflow-visible${hot ? " has-hover" : ""}`}
        style={FONT_STYLE}
        role="group"
        aria-label={ariaLabel}
        aria-describedby={descriptionId}
      >
        {layout.headers.map((header) => (
          <text
            key={header.text}
            x={header.x}
            y={header.y}
            textAnchor={header.anchor}
            fontSize={header.fontSize}
            fontWeight={header.fontWeight}
            letterSpacing={header.letterSpacing}
          >
            {header.spans.map((span) => (
              <tspan key={span.text} fill={span.fill}>
                {span.text}
              </tspan>
            ))}
          </text>
        ))}
        {layout.bands.map((band) => (
          <path
            key={band.key}
            className={`band band-in${hotClass(band.keys)}`}
            d={band.d}
            fill={band.color}
            fillOpacity={isHot(band.keys) ? 0.42 : band.opacity}
            {...hover(band.keys[0])}
          />
        ))}
        {layout.nodes.map((node) => (
          // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: 項目は「項目名 金額（割合）」の画像として読み上げ、キーボードでもたどってつながる帯を強調できるようにする
          <rect
            key={node.key}
            className={`node grow${node.right ? " r" : ""}${hotClass(node.keys)}`}
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.height}
            rx={node.rx}
            fill={node.color}
            role="img"
            aria-label={node.ariaLabel}
            tabIndex={0}
            onFocus={() => setFocused(node.key)}
            onBlur={() => setFocused(null)}
            {...hover(node.key)}
          />
        ))}
        {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: SVG の g・text はフォーカスを受けない（誤検知） */}
        <g aria-hidden="true">
          {layout.labels.map((label) => (
            <g key={label.key} className={`lbl${hotClass(label.keys)}`}>
              {label.texts.map((text, i) => (
                <text
                  key={i}
                  x={text.x}
                  y={text.y}
                  textAnchor={text.anchor}
                  dominantBaseline="middle"
                  fontSize={text.fontSize}
                  fontWeight={text.fontWeight}
                  fill={text.fill}
                  style={text.numeric ? NUMERIC_STYLE : undefined}
                  {...(text.halo ? { ...HALO, strokeWidth: text.halo } : {})}
                >
                  {text.text}
                </text>
              ))}
              {label.pills.map((pill, i) => (
                <g key={`p${i}`}>
                  <rect
                    x={pill.x}
                    y={pill.y}
                    width={pill.width}
                    height={pill.height}
                    rx={pill.height / 2}
                    fill={pill.fill}
                  />
                  <text
                    x={pill.x + pill.width / 2}
                    y={pill.y + pill.height / 2 + 0.5}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={pill.fontSize}
                    fontWeight={700}
                    fill={pill.textFill}
                    style={NUMERIC_STYLE}
                  >
                    {pill.text}
                  </text>
                </g>
              ))}
            </g>
          ))}
        </g>
        <g>
          <rect
            className="node"
            x={layout.hub.x}
            y={layout.hub.y}
            width={layout.hub.width}
            height={layout.hub.height}
            rx={layout.hub.rx}
            fill={layout.hub.color}
          />
          {[layout.hub.title, layout.hub.amount].map((text, i) =>
            text ? (
              <text
                key={text.text}
                x={text.x}
                y={text.y}
                textAnchor="middle"
                fontSize={text.fontSize}
                fontWeight={text.fontWeight}
                fill="#0B0F0E"
                style={i === 1 ? NUMERIC_STYLE : undefined}
              >
                {text.text}
              </text>
            ) : null,
          )}
        </g>
      </svg>
      <p id={descriptionId} className="sr-only">
        {ariaDescription}
      </p>
      <style jsx global>{`
        /* 画面に入ったときの描き出しは v9 の「A：ワイプ（左から速く）」（.mt-sk.mt-ska-a）と同じ速さ */
        .sankey-chart .band {
          transition:
            fill-opacity 0.35s,
            opacity 0.35s cubic-bezier(0.2, 0.7, 0.1, 1),
            clip-path 0.8s cubic-bezier(0.3, 0.7, 0.2, 1) 0.1s;
        }
        .sankey-chart .node {
          outline: none;
          transition:
            opacity 0.35s cubic-bezier(0.2, 0.7, 0.1, 1),
            transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
        }
        .sankey-chart .lbl {
          transition: opacity 0.35s cubic-bezier(0.2, 0.7, 0.1, 1);
        }
        .sankey-chart .has-hover .band,
        .sankey-chart .has-hover .lbl,
        .sankey-chart .has-hover .node {
          opacity: 0.22;
        }
        .sankey-chart .has-hover .is-hot {
          opacity: 1 !important;
        }
        .sankey-chart .grow {
          transform-box: fill-box;
          transform-origin: left center;
          transform: scaleX(0);
        }
        .sankey-chart .grow.r {
          transform-origin: right center;
        }
        .sankey-chart.is-in .grow {
          transform: none;
        }
        .sankey-chart .band-in {
          clip-path: inset(0 100% 0 0);
        }
        .sankey-chart.is-in .band-in {
          clip-path: inset(0 0 0 0);
        }
        @media (prefers-reduced-motion: reduce) {
          .sankey-chart .grow,
          .sankey-chart .band-in {
            transform: none;
            clip-path: none;
            transition: none;
          }
        }
        /* 印刷・ページ保存では、画面に入る前（伸びる前）の図も描き終えた形で出す */
        @media print {
          .sankey-chart .grow,
          .sankey-chart .band-in {
            transform: none !important;
            clip-path: none !important;
            transition: none !important;
          }
          /* ホバー・フォーカス中に印刷しても、ほかの帯やラベルを薄くしない */
          .sankey-chart .band,
          .sankey-chart .lbl,
          .sankey-chart .node {
            opacity: 1 !important;
          }
        }
      `}</style>
    </div>
  );
}
