"use client";
import "client-only";
import { useEffect, useRef, useState } from "react";
import { COUNT_UP_DURATION_MS, countUpText, parseCountUpTarget } from "@/client/lib/count-up";
import { useInView } from "@/client/lib/use-in-view";

interface CountUpNumberProps {
  value: string;
  amountKey?: string;
  className?: string;
}

export default function CountUpNumber({ value, amountKey, className }: CountUpNumberProps) {
  const key = amountKey ?? value;
  const { ref, inView } = useInView<HTMLElement>();
  const [frame, setFrame] = useState<{ value: string; text: string } | null>(null);
  // why: React の StrictMode は開発時に effect を 2 回走らせるので、真偽値ではなく数えはじめた値で判定する
  const startedForRef = useRef<string | null>(null);
  const lockedRef = useRef(false);

  useEffect(() => {
    if (!inView || lockedRef.current) return;
    if (startedForRef.current !== null && startedForRef.current !== key) {
      lockedRef.current = true;
      return;
    }
    startedForRef.current = key;
    const target = parseCountUpTarget(value);
    if (target === null || target === 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const progress = (now - start) / COUNT_UP_DURATION_MS;
      if (progress >= 1) {
        setFrame(null);
        return;
      }
      setFrame({ value, text: countUpText(target, progress) });
      raf = requestAnimationFrame(step);
    };
    setFrame({ value, text: countUpText(target, 0) });
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      setFrame(null);
    };
  }, [inView, value, key]);

  if (value === "") return null;
  return (
    <b ref={ref} className={className}>
      {frame !== null && frame.value === value ? frame.text : value}
    </b>
  );
}
