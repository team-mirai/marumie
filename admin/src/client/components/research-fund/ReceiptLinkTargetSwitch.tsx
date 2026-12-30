"use client";
import "client-only";

import { Button } from "@/client/components/ui";
import { useSwitchTarget } from "@/client/components/layout/TargetSelector";
import { type ReceiptLink, receiptLinkUrl } from "@/client/lib";

export function ReceiptLinkTargetSwitch({
  target,
  link,
}: {
  target: { key: string; name: string; year: number };
  link: ReceiptLink;
}) {
  const { busy, switchTo } = useSwitchTarget();
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-lg font-bold tracking-[0.04em]">仕訳の確認・編集</h1>
      <p className="text-sm">
        このリンクは、いま選んでいる対象とは別の、{target.name}・
        <span className="font-latin">{target.year}</span>年の帳簿を指しています。
      </p>
      <Button
        type="button"
        disabled={busy}
        onClick={() =>
          switchTo(
            target.key,
            "entries",
            new URL(receiptLinkUrl(window.location.href, link)).search,
          )
        }
      >
        対象を切り替えて開く
      </Button>
    </div>
  );
}
