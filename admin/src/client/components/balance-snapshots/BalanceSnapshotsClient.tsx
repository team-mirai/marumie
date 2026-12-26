"use client";
import "client-only";

import { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";
import { CircleNotch } from "@phosphor-icons/react/dist/ssr";
import type { BalanceSnapshot } from "@/server/contexts/shared/domain/models/balance-snapshot";
import BalanceSnapshotForm from "@/client/components/balance-snapshots/BalanceSnapshotForm";
import BalanceSnapshotList from "@/client/components/balance-snapshots/BalanceSnapshotList";
import CurrentBalance from "@/client/components/balance-snapshots/CurrentBalance";
import { apiClient } from "@/client/lib/api-client";
import {
  createBalanceSnapshot,
  type CreateBalanceSnapshotData,
} from "@/server/contexts/shared/presentation/actions/create-balance-snapshot";
import { deleteBalanceSnapshot } from "@/server/contexts/shared/presentation/actions/delete-balance-snapshot";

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
  const [loadFailed, setLoadFailed] = useState(false);

  const latestRequestId = useRef(0);

  const loadSnapshots = useCallback(async (orgId: string) => {
    const requestId = ++latestRequestId.current;
    const isLatest = () => requestId === latestRequestId.current;

    if (!orgId) {
      setSnapshots([]);
      setCurrentBalance(null);
      setLoadFailed(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const data = await apiClient.getBalanceSnapshots(orgId);
      if (!isLatest()) return;
      setSnapshots(data.snapshots);
      setCurrentBalance(data.current);
      setLoadFailed(false);
    } catch (error) {
      console.error("Failed to load balance snapshots:", error);
      if (!isLatest()) return;
      setSnapshots([]);
      setCurrentBalance(null);
      setLoadFailed(true);
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshots(politicalOrganizationId);
  }, [politicalOrganizationId, loadSnapshots]);

  const handleFormSubmit = async (data: CreateBalanceSnapshotData) => {
    const result = await createBalanceSnapshot(data);
    if (result.success) await loadSnapshots(politicalOrganizationId);
    return result;
  };

  const handleDelete = async (id: string) => {
    try {
      const result = await deleteBalanceSnapshot(id);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("残高スナップショットを削除しました");
      await loadSnapshots(politicalOrganizationId);
    } catch (error) {
      console.error("Failed to delete balance snapshot:", error);
      toast.error("残高スナップショットの削除に失敗しました");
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

        <CurrentBalance snapshot={currentBalance} loadFailed={loadFailed} />
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <h2 className="text-base font-bold text-foreground">残高スナップショット一覧</h2>
        <div className="mt-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <CircleNotch aria-hidden className="size-4 animate-spin text-primary" />
              読み込み中...
            </div>
          ) : loadFailed ? (
            <p role="alert" className="py-8 text-center text-sm text-destructive">
              残高スナップショットの一覧を取得できませんでした。ページを再読み込みしてください
            </p>
          ) : (
            <BalanceSnapshotList
              readOnly={readOnly}
              snapshots={snapshots}
              onDelete={handleDelete}
            />
          )}
        </div>
      </div>
    </div>
  );
}
