"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { sameOriginUrl } from "@/client/lib/same-origin-url";
import { isGlobalAdminScreen } from "@/server/contexts/shared/domain/models/global-admin-screen";

function readScreen(storageKey: string): string | null {
  try {
    const url = sameOriginUrl(sessionStorage.getItem(storageKey));
    if (url === null) return null;
    const { pathname, search } = new URL(url);
    return `${pathname}${search}`;
  } catch {
    return null;
  }
}

function writeScreen(storageKey: string, screen: string): void {
  try {
    sessionStorage.setItem(storageKey, screen);
  } catch {
    // why: ブラウザの設定によっては sessionStorage に触れるだけで例外になる
  }
}

export function useLastLedgerScreen(storageKey: string): string | null {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [lastScreen, setLastScreen] = useState<string | null>(null);
  const isLedgerScreen = pathname !== "/" && !isGlobalAdminScreen(pathname);
  const screen = search ? `${pathname}?${search}` : pathname;

  useEffect(() => {
    if (isLedgerScreen) writeScreen(storageKey, screen);
    else setLastScreen(readScreen(storageKey));
  }, [isLedgerScreen, screen, storageKey]);

  return lastScreen;
}
