"use client";

import { createContext, useContext, useEffect } from "react";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import type {
  AdminTargetChoice,
  AdminTargetChoiceGroup,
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
        const { destination } = JSON.parse(event.newValue);
        const url = new URL(destination, window.location.origin);
        if (url.origin === window.location.origin) window.location.assign(url);
      } catch {
        window.location.reload();
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [syncKey]);
  return (
    <Context.Provider value={{ choiceGroups, currentChoice, currentTarget, syncKey }}>
      {children}
    </Context.Provider>
  );
}

export function useAdminTarget() {
  const context = useContext(Context);
  if (!context) throw new Error("AdminTargetProvider is required");
  return context;
}
