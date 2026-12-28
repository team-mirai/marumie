"use client";
import "client-only";

import { useState, useId } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { CircleNotch } from "@phosphor-icons/react/dist/ssr";
import { Button, Input, Label } from "@/client/components/ui";
import { useUnsavedChanges } from "@/client/lib/unsaved-changes";
import { BalanceSnapshot } from "@/server/contexts/shared/domain/models/balance-snapshot";

interface BalanceSnapshotFormProps {
  politicalOrganizationId: string;
  onSubmit: (data: {
    politicalOrganizationId: string;
    snapshotDate: string;
    balance: number;
  }) => Promise<{ success: true } | { success: false; error: string }>;
}

export default function BalanceSnapshotForm({
  politicalOrganizationId,
  onSubmit,
}: BalanceSnapshotFormProps) {
  const [snapshotDate, setSnapshotDate] = useState<string>("");
  const [balance, setBalance] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dateError, setDateError] = useState<string>("");
  const [successMessage, setSuccessMessage] = useState<string>("");
  const [submitError, setSubmitError] = useState<string>("");

  useUnsavedChanges(snapshotDate !== "" || balance !== "");

  const dateInputId = useId();
  const balanceInputId = useId();
  const dateErrorId = useId();

  const validateDate = (dateValue: string) => {
    if (!dateValue) {
      setDateError("");
      return true;
    }

    // why: Date は YYYY-MM-DD だけの文字列を UTC の 0 時として読む
    const error = BalanceSnapshot.validateSnapshotDate(new Date(dateValue));
    setDateError(error ?? "");
    return error === null;
  };

  const handleDateChange = (e: ChangeEvent<HTMLInputElement>) => {
    const newDate = e.target.value;
    setSnapshotDate(newDate);
    validateDate(newDate);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!snapshotDate || !balance) return;

    if (!validateDate(snapshotDate)) {
      return;
    }

    setIsSubmitting(true);
    setSuccessMessage("");
    setSubmitError("");
    try {
      const result = await onSubmit({
        politicalOrganizationId,
        snapshotDate,
        balance: parseFloat(balance),
      });

      if (!result.success) {
        setSubmitError(result.error);
        return;
      }

      setSuccessMessage("残高スナップショットが正常に登録されました");
      setSnapshotDate("");
      setBalance("");

      setTimeout(() => {
        setSuccessMessage("");
      }, 3000);
    } catch (error) {
      console.error("Failed to create balance snapshot:", error);
      setSubmitError("残高スナップショットの登録に失敗しました");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex flex-wrap items-start gap-4">
        <div className="flex w-48 flex-col gap-1.5">
          <Label htmlFor={dateInputId}>
            残高日付 <span className="text-destructive">*</span>
          </Label>
          <Input
            id={dateInputId}
            type="date"
            value={snapshotDate}
            onChange={handleDateChange}
            className="font-latin text-[13px]"
            aria-invalid={dateError ? true : undefined}
            aria-describedby={dateError ? dateErrorId : undefined}
            required
          />
          {dateError && (
            <p id={dateErrorId} className="text-xs text-destructive">
              {dateError}
            </p>
          )}
        </div>

        <div className="flex w-48 flex-col gap-1.5">
          <Label htmlFor={balanceInputId}>
            残高 (円) <span className="text-destructive">*</span>
          </Label>
          <Input
            id={balanceInputId}
            type="number"
            step={0.01}
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            placeholder="0"
            className="font-latin text-[13px]"
            required
          />
        </div>

        <div className="self-end">
          <Button type="submit" disabled={!snapshotDate || !balance || isSubmitting || !!dateError}>
            {isSubmitting ? (
              <>
                <CircleNotch aria-hidden className="animate-spin" />
                登録中...
              </>
            ) : (
              "残高を登録"
            )}
          </Button>
        </div>
      </form>

      {submitError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-destructive bg-destructive-hover p-3 text-sm text-destructive"
        >
          {submitError}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-primary-active bg-accent p-3 text-sm text-primary-active"
        >
          {successMessage}
        </div>
      )}
    </div>
  );
}
