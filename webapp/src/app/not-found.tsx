import type { Metadata } from "next";
import Link from "next/link";
import MainColumn from "@/client/components/layout/MainColumn";
import MainColumnCard from "@/client/components/layout/MainColumnCard";

const CHEVRON_PATH = "M9 5l7 7-7 7";

export const metadata: Metadata = {
  title: "ページが見つかりません",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <MainColumn>
      <MainColumnCard className="flex flex-col items-center justify-center py-16 text-center">
        {/* 見出しと説明文は、トップページのセクション見出し（HomeSectionHeading）と同じ書体・色にする。見出しは PC だけ一段小さくする */}
        <h1 className="m-0 break-keep text-[30px] min-[641px]:text-[40px] font-black leading-[1.18] tracking-[0.01em] [font-feature-settings:'palt'] [overflow-wrap:anywhere]">
          ページが見つかりません
        </h1>
        <p className="mt-4 mb-0 max-w-[40em] text-[14px] font-medium leading-[1.85] text-[#4B5563] min-[641px]:text-[15px]">
          お探しのページは存在しないか、移動または削除された可能性があります。
          入力したURLに間違いがないかご確認ください。
        </p>
        <div className="mt-10 flex w-full justify-center">
          {/* トップページの「〇〇の収支を詳しく」ボタン（HomeOrganizationCard）と同じ見た目にする */}
          <Link
            href="/"
            className="pill-arrow inline-flex h-12 w-full items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#0B0F0E] px-3.5 text-[clamp(12px,3.8vw,15px)] font-extrabold text-white transition-colors hover:bg-[#0F8472] min-[641px]:h-[52px] min-[641px]:w-auto min-[641px]:min-w-[min(100%,360px)] min-[641px]:gap-1.5 min-[641px]:px-7 min-[641px]:text-[15px]"
          >
            トップページへ戻る
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="flex-shrink-0"
            >
              <path d={CHEVRON_PATH} />
            </svg>
          </Link>
        </div>
      </MainColumnCard>
    </MainColumn>
  );
}
