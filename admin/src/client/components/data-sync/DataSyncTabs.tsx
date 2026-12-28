"use client";
import "client-only";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/client/components/ui";
import {
  DATA_SYNC_DIRECTIONS,
  DATA_SYNC_KINDS,
  type DataSyncView,
  dataSyncHref,
  parseDataSyncView,
} from "@/client/lib/data-sync-view";

export function DataSyncTabs({ view }: { view: DataSyncView }) {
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
    <div className="mb-6 flex flex-wrap items-center gap-4">
      <Tabs value={requested.direction} onValueChange={(direction) => open({ direction })}>
        <TabsList aria-label="同期の操作">
          {DATA_SYNC_DIRECTIONS.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Tabs value={requested.kind} onValueChange={(kind) => open({ kind })}>
        <TabsList aria-label="データの種類">
          {DATA_SYNC_KINDS.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
