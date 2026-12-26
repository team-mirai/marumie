"use client";
import "client-only";

import { useEffect } from "react";

export default function RevealOnScroll() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]")).filter(
      (el) => el.getBoundingClientRect().top >= window.innerHeight,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.1 },
    );
    for (const el of targets) {
      el.classList.add(armedClassOf(el));
      observer.observe(el);
    }
    return () => {
      observer.disconnect();
      for (const el of targets) el.classList.remove(armedClassOf(el), "is-in");
    };
  }, []);

  return null;
}

function armedClassOf(el: HTMLElement): string {
  return el.dataset.reveal === "mask" ? "reveal-mask-armed" : "reveal-armed";
}
