"use client";
import "client-only";

import { useState, useEffect, useCallback } from "react";
import { CircleNotch } from "@phosphor-icons/react/dist/ssr";
import type { BalanceSnapshot } from "@/server/contexts/shared/domain/models/balance-snapshot";
import BalanceSnapshotForm from "@/client/components/balance-snapshots/BalanceSnapshotForm";
import BalanceSnapshotList from "@/client/components/balance-snapshots/BalanceSnapshotList";
import CurrentBalance from "@/client/components/balance-snapshots/CurrentBalance";
import { apiClient } from "@/client/lib/api-client";

interface BalanceSnapshotsClientProps {
  readOnly: boolean;
  politicalOrganizationId: string;
}

export default function BalanceSnapshotsClient({
  readOnly,
  politicalOrganizationId,
}: BalanceSnapshotsClientProps) {
  const [snapshots, setSnapshots] = useState<BalanceSnapshot[]>([]);
  const [currentBalance, setCurrentBalance] = useState<BalanceSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const loadSnapshots = useCallback(async (orgId: string) => {
    if (!orgId) {
      setSnapshots([]);
      setCurrentBalance(null);
      return;
    }

    setLoading(true);
    try {
      const data = await apiClient.getBalanceSnapshots(orgId);
      setSnapshots(data.snapshots);
      setCurrentBalance(data.current);
    } catch (error) {
      console.error("Failed to load balance snapshots:", error);
      setSnapshots([]);
      setCurrentBalance(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshots(politicalOrganizationId);
  }, [politicalOrganizationId, loadSnapshots]);

  const handleFormSubmit = async (data: {
    politicalOrganizationId: string;
    snapshotDate: string;
    balance: number;
  }) => {
    try {
      const { createBalanceSnapshot } = await import(
        "@/server/contexts/shared/presentation/actions/create-balance-snapshot"
      );

      await createBalanceSnapshot(data);

      console.log("Balance snapshot created successfully");

      await loadSnapshots(politicalOrganizationId);
    } catch (error) {
      console.error("Failed to create balance snapshot:", error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-6">
        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="text-[13px] font-bold text-foreground">残高を登録</h2>
          <fieldset disabled={readOnly} className="mt-3">
            <BalanceSnapshotForm
              politicalOrganizationId={politicalOrganizationId}
              onSubmit={handleFormSubmit}
            />
          </fieldset>
        </div>

        <CurrentBalance snapshot={currentBalance} />
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <h2 className="text-base font-bold text-foreground">残高スナップショット一覧</h2>
        <div className="mt-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <CircleNotch aria-hidden className="size-4 animate-spin text-primary" />
              読み込み中...
            </div>
          ) : (
            <BalanceSnapshotList readOnly={readOnly} snapshots={snapshots} />
          )}
        </div>
      </div>
    </div>
  );
}
