"use client";
import { useState } from "react";
import {
  entryTargets,
  type JournalMutation,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import { todayInJst } from "@/server/contexts/research-fund/domain/models/calendar-date";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";

export function useJournalAdvance({ mutate, run }: JournalMutation) {
  const [assigning, setAssigning] = useState(false);
  const [assigned, setAssigned] = useState("");
  const [settling, setSettling] = useState(false);
  const [settledAt, setSettledAt] = useState("");
  const [today, setToday] = useState("");

  function startAssigning() {
    setAssigned("");
    setAssigning(true);
  }

  function startSettling() {
    const jst = todayInJst(new Date());
    setToday(jst);
    setSettledAt(jst);
    setSettling(true);
  }

  function assign(entries: readonly ReviewEntry[], advancedBy: string) {
    run({
      request: () =>
        mutate({ type: "set-advanced-by", targets: entryTargets(entries), advancedBy }),
      notice: ({ advance: { updated, advancedBy: saved } = { updated: 0, advancedBy: null } }) => ({
        message:
          saved === null
            ? `${updated}件の立替者を解除しました`
            : `${updated}件の立替者を「${saved}」にしました`,
      }),
      onSuccess: () => {
        setAssigning(false);
        setAssigned("");
      },
      clearsChecked: true,
    });
  }

  function settle(entries: readonly ReviewEntry[], date: string) {
    run({
      request: () =>
        mutate({ type: "settle-many", targets: entryTargets(entries), settledAt: date }),
      notice: ({
        settlement: { settled, settledAt: saved } = { settled: 0, settledAt: date },
      }) => ({
        message: `${settled}件の立替を精算済（${saved.replaceAll("-", ".")}）にしました`,
      }),
      onSuccess: () => setSettling(false),
      clearsChecked: true,
    });
  }

  function unsettle(entries: readonly ReviewEntry[]) {
    run({
      request: () => mutate({ type: "unsettle-many", targets: entryTargets(entries) }),
      notice: ({ unsettled = 0 }) => ({ message: `${unsettled}件を未精算に戻しました` }),
      clearsChecked: true,
    });
  }

  return {
    assigning,
    setAssigning,
    startAssigning,
    assigned,
    setAssigned,
    settling,
    setSettling,
    startSettling,
    settledAt,
    setSettledAt,
    today,
    assign,
    settle,
    unsettle,
  };
}
