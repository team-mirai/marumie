import { todayInJst } from "@/server/contexts/shared/domain/models/jst-date";

export interface BalanceSnapshot {
  id: string;
  political_organization_id: string;
  snapshot_date: Date;
  balance: number;
  created_at: Date;
  updated_at: Date;
}

export interface BalanceSnapshotOverview {
  snapshots: BalanceSnapshot[];
  current: BalanceSnapshot | null;
}

const FUTURE_SNAPSHOT_DATE_MESSAGE = "未来の日付は登録できません";

// why: DB の date 型は Prisma から UTC の 0 時の Date として返る
function toCalendarDate(snapshotDate: Date): string {
  return snapshotDate.toISOString().slice(0, 10);
}

function isNewerThan(a: BalanceSnapshot, b: BalanceSnapshot): boolean {
  const byDate = a.snapshot_date.getTime() - b.snapshot_date.getTime();
  if (byDate !== 0) return byDate > 0;
  return a.created_at.getTime() > b.created_at.getTime();
}

export const BalanceSnapshot = {
  validateSnapshotDate(snapshotDate: Date, now: Date = new Date()): string | null {
    if (Number.isNaN(snapshotDate.getTime())) return null;
    return toCalendarDate(snapshotDate) > todayInJst(now) ? FUTURE_SNAPSHOT_DATE_MESSAGE : null;
  },

  current(snapshots: readonly BalanceSnapshot[]): BalanceSnapshot | null {
    let latest: BalanceSnapshot | null = null;
    for (const snapshot of snapshots) {
      if (latest === null || isNewerThan(snapshot, latest)) {
        latest = snapshot;
      }
    }
    return latest;
  },
};
