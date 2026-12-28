"use client";
import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

// why: React はハイドレーション前の入力を state に取り込まず、DOM には入力した値が残るので、表示と state が食い違う
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
