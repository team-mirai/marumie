"use client";
import "client-only";

import { useEffect, useRef, useState } from "react";

interface AboutLoopVideoProps {
  src: string;
  poster: string;
  width: number;
  height: number;
  label: string;
  className?: string;
}

export default function AboutLoopVideo({
  src,
  poster,
  width,
  height,
  label,
  className = "",
}: AboutLoopVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const apply = (reduce: boolean) => {
      setReduceMotion(reduce);
      if (reduce) {
        video.pause();
        return;
      }
      // why: ブラウザは設定によって自動再生を拒否し、play() が reject する
      video.play()?.catch(() => {});
    };
    apply(query?.matches ?? false);
    if (!query) return;
    const handleChange = (event: MediaQueryListEvent) => apply(event.matches);
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      width={width}
      height={height}
      muted
      loop
      playsInline
      preload="metadata"
      controls={reduceMotion}
      aria-label={label}
      className={className}
    />
  );
}
