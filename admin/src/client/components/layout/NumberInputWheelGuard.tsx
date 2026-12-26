"use client";

import { useEffect } from "react";
import { blurFocusedNumberInputOnWheel } from "@/client/lib/number-input-wheel";

export function NumberInputWheelGuard() {
  useEffect(() => {
    document.addEventListener("wheel", blurFocusedNumberInputOnWheel, {
      capture: true,
      passive: true,
    });
    return () => {
      document.removeEventListener("wheel", blurFocusedNumberInputOnWheel, { capture: true });
    };
  }, []);
  return null;
}
