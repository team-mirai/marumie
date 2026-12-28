"use client";
import "client-only";

import Link from "next/link";
import { Button } from "@/client/components/ui";
import { useAdminTarget } from "@/client/components/layout/AdminTargetProvider";
import { useSwitchTarget } from "@/client/components/layout/TargetSelector";
import { AdminTargetKey } from "@/server/contexts/shared/domain/models/admin-target";
import {
  type BookScreen,
  bookScreenPath,
} from "@/server/contexts/shared/domain/models/admin-target-destination";

const ACTIONS: { screen: BookScreen; label: string; variant: "default" | "outline" }[] = [
  { screen: "scan", label: "スキャンする", variant: "default" },
  { screen: "entries", label: "仕訳を確認", variant: "outline" },
];

export function OpenBookButtons({
  politicianId,
  bookId,
}: {
  politicianId: string;
  bookId: string;
}) {
  const { currentTarget } = useAdminTarget();
  const { busy, switchTo } = useSwitchTarget();
  const key = AdminTargetKey.book(bookId);
  return ACTIONS.map(({ screen, label, variant }) =>
    key === currentTarget?.key ? (
      <Button key={screen} size="sm" variant={variant} asChild>
        <Link href={bookScreenPath({ politicianId, bookId }, screen)}>{label}</Link>
      </Button>
    ) : (
      <Button
        key={screen}
        size="sm"
        variant={variant}
        disabled={busy}
        onClick={() => switchTo(key, screen)}
      >
        {label}
      </Button>
    ),
  );
}
