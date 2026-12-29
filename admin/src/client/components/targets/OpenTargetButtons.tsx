"use client";
import "client-only";

import Link from "next/link";
import { Button } from "@/client/components/ui";
import { useSwitchTarget } from "@/client/components/layout/TargetSelector";
import type { AdminTargetChoice } from "@/server/contexts/shared/domain/models/admin-target-choice";
import { politicianSettingsScreen } from "@/server/contexts/shared/domain/models/admin-target-destination";

export function OpenTargetButtons({ pick }: { pick: AdminTargetChoice["pick"] }) {
  const { busy, switchTo } = useSwitchTarget();
  if (pick.type === "create-book")
    return (
      <>
        <Button variant="outline" size="sm" asChild>
          <Link href={politicianSettingsScreen(pick.politicianId)}>設定</Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href={pick.href}>年度帳簿を作る</Link>
        </Button>
      </>
    );
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => switchTo(pick.key, "settings")}
      >
        設定
      </Button>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => switchTo(pick.key)}>
        帳簿を開く
      </Button>
    </>
  );
}
