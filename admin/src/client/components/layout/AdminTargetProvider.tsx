"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect } from "react";
import { sameOriginUrl } from "@/client/lib/same-origin-url";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import {
  type AdminTargetChoice,
  type AdminTargetChoiceGroup,
  findChoiceWithoutBookAt,
} from "@/server/contexts/shared/domain/models/admin-target-choice";

type TargetContext = {
  choiceGroups: AdminTargetChoiceGroup[];
  currentChoice: AdminTargetChoice | null;
  currentTarget: AdminTarget | null;
  syncKey: string;
};
const Context = createContext<TargetContext | null>(null);

export function AdminTargetProvider({
  choiceGroups,
  currentChoice,
  currentTarget,
  syncKey,
  children,
}: TargetContext & { children: React.ReactNode }) {
  useEffect(() => {
    // why: ブラウザの cookie は全タブで共有されるので、別のタブで対象を切り替えると、このタブの操作も新しい対象に向く
    const sync = (event: StorageEvent) => {
      if (event.key !== syncKey || !event.newValue) return;
      try {
        const url = sameOriginUrl(JSON.parse(event.newValue)?.destination);
        if (url !== null) window.location.assign(url);
      } catch {
        window.location.reload();
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [syncKey]);
  const choiceWithoutBook = findChoiceWithoutBookAt(
    choiceGroups.flatMap(({ choices }) => choices),
    usePathname(),
  );
  const current = choiceWithoutBook
    ? { currentChoice: choiceWithoutBook, currentTarget: null }
    : { currentChoice, currentTarget };
  return (
    <Context.Provider value={{ choiceGroups, ...current, syncKey }}>{children}</Context.Provider>
  );
}

export function useAdminTarget() {
  const context = useContext(Context);
  if (!context) throw new Error("AdminTargetProvider is required");
  return context;
}
