"use client";
import "client-only";
import { useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui";
import {
  AssignmentCheckboxes,
  type AssignmentOption,
} from "@/client/components/user-management/AssignmentCheckboxes";

interface AssignmentDialogProps {
  email: string;
  targetName: string;
  options: readonly AssignmentOption[];
  assignedIds: string[];
  onSave: (assignedIds: string[]) => Promise<{ ok: true } | { ok: false; error: string }>;
  onClose: () => void;
}

export function AssignmentDialog({
  email,
  targetName,
  options,
  assignedIds,
  onSave,
  onClose,
}: AssignmentDialogProps) {
  const [selected, setSelected] = useState<string[]>(assignedIds);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (open: boolean) => {
    if (!open && !isSaving) onClose();
  };

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    try {
      const result = await onSave(selected);
      if (result.ok) {
        onClose();
      } else {
        setError(result.error);
      }
    } catch (e) {
      console.error("Error updating assignments:", e);
      setError(e instanceof Error ? e.message : "不明なエラー");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={true} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85vh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>担当{targetName}の変更</DialogTitle>
          <DialogDescription className="font-latin">{email}</DialogDescription>
        </DialogHeader>

        {options.length === 0 ? (
          <p className="text-sm text-muted-foreground">{targetName}が登録されていません</p>
        ) : (
          <AssignmentCheckboxes
            idPrefix="assignment-dialog"
            ariaLabelPrefix={`${email} の担当${targetName}: `}
            options={options}
            selectedIds={selected}
            disabled={isSaving}
            onChange={setSelected}
            className="flex-col items-start gap-2"
          />
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            担当の更新に失敗しました: {error}
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            キャンセル
          </Button>
          <Button type="button" onClick={handleSave} disabled={isSaving || options.length === 0}>
            {isSaving ? "保存中..." : "保存"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
