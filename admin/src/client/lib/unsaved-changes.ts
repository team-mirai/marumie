"use client";
import { useEffect, useState } from "react";

const unsavedForms = new Set<symbol>();

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (unsavedForms.size === 0) return;
  event.preventDefault();
  event.returnValue = "";
}

export function confirmLeavingUnsavedChanges(): boolean {
  return unsavedForms.size === 0 || window.confirm("未保存の変更を破棄して移動しますか？");
}

export function forgetUnsavedChanges(): void {
  unsavedForms.clear();
}

export function useUnsavedChanges(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const form = Symbol("unsaved-form");
    unsavedForms.add(form);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      unsavedForms.delete(form);
      if (unsavedForms.size === 0) window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [dirty]);
}

export function useUnsavedInput<T>(input: T): { markSaved: (savedInput?: T) => void } {
  const current = JSON.stringify(input);
  const [saved, setSaved] = useState(current);
  useUnsavedChanges(current !== saved);
  return { markSaved: (savedInput = input) => setSaved(JSON.stringify(savedInput)) };
}
