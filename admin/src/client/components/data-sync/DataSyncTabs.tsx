"use client";
import "client-only";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/client/components/ui";
import {
  DATA_SYNC_DIRECTIONS,
  DATA_SYNC_KINDS,
  type DataSyncKind,
  type DataSyncView,
  dataSyncHref,
  parseDataSyncView,
} from "@/client/lib/data-sync-view";

const KindContext = createContext<{
  kind: DataSyncKind;
  selectKind: (kind: DataSyncKind) => void;
} | null>(null);

export function DataSyncTabs({ view, children }: { view: DataSyncView; children: ReactNode }) {
  const router = useRouter();
  const [requested, setRequested] = useState(view);
  useEffect(() => {
    setRequested(view);
  }, [view]);

  const open = (next: { direction?: string; kind?: string }) => {
    const nextView = parseDataSyncView({ ...requested, ...next });
    setRequested(nextView);
    router.push(dataSyncHref(nextView));
  };

  return (
    <Tabs
      className="gap-4"
      value={requested.direction}
      onValueChange={(direction) => open({ direction })}
    >
      <TabsList aria-label="書き出しと取り込み">
        {DATA_SYNC_DIRECTIONS.map(({ value, label }) => (
          <TabsTrigger key={value} value={value}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value={requested.direction}>
        <KindContext value={{ kind: requested.kind, selectKind: (kind) => open({ kind }) }}>
          {children}
        </KindContext>
      </TabsContent>
    </Tabs>
  );
}

export function DataSyncKindField() {
  const context = useContext(KindContext);
  if (!context) throw new Error("DataSyncKindField は DataSyncTabs の中で使ってください");

  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-bold">データの種類</legend>
      <div className="flex gap-5 pt-1 text-sm">
        {DATA_SYNC_KINDS.map(({ value, label }) => (
          <label key={value} className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="data-sync-kind"
              className="size-4 accent-primary-active"
              checked={context.kind === value}
              onChange={() => context.selectKind(value)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
