"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, type TouchEvent, useLayoutEffect, useRef, useState } from "react";
import {
  parseSwitchMemo,
  SWITCH_MEMO_KEY,
  type SwitchDirection,
  serializeSwitchMemo,
  swipeCardStyle,
  swipeDirection,
  swipeIsHorizontal,
} from "@/client/lib/politician-switch";

interface SwitchTarget {
  slug: string;
  name: string;
  href: string;
}

interface PoliticianSwitchNav {
  prev: SwitchTarget;
  next: SwitchTarget;
  dots: { slug: string }[];
}

interface Props {
  currentSlug: string;
  nav: PoliticianSwitchNav | null;
  pcCard: ReactNode;
  spCard: ReactNode;
  position: ReactNode;
}

const SP_QUERY = "(max-width: 640px)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function Chevron({ direction }: { direction: "prev" | "next" }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === "prev" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

const NAV_BUTTON_CLASS =
  "politician-switch-nav absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/90 bg-white/60 text-[#0B0F0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_12px_26px_-12px_rgba(10,60,52,0.5),0_2px_6px_rgba(10,60,52,0.1)] backdrop-blur-[14px] hover:bg-white/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F8472] min-[641px]:h-10 min-[641px]:w-10 min-[641px]:border-0 min-[641px]:bg-white min-[641px]:shadow-[0_2px_6px_rgba(11,15,14,0.10),0_8px_20px_rgba(11,15,14,0.10)] min-[641px]:backdrop-blur-none min-[641px]:hover:bg-[#E2F6F3] min-[641px]:hover:text-[#0F8472]";

export default function PoliticianCardSwitcher({
  currentSlug,
  nav,
  pcCard,
  spCard,
  position,
}: Props) {
  const router = useRouter();
  const spCardRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  const [enterDirection, setEnterDirection] = useState<SwitchDirection | null>(null);
  const [activeDot, setActiveDot] = useState(currentSlug);

  useLayoutEffect(() => {
    let memo = null;
    try {
      memo = parseSwitchMemo(sessionStorage.getItem(SWITCH_MEMO_KEY), currentSlug);
      sessionStorage.removeItem(SWITCH_MEMO_KEY);
    } catch {
      // why: ブラウザの設定によっては sessionStorage に触れるだけで例外になる
    }
    if (!memo) return;
    setEnterDirection(memo.direction);
    setActiveDot(memo.from);
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setActiveDot(currentSlug));
    });
    return () => cancelAnimationFrame(frame);
  }, [currentSlug]);

  const remember = (target: SwitchTarget, direction: SwitchDirection) => {
    try {
      sessionStorage.setItem(
        SWITCH_MEMO_KEY,
        serializeSwitchMemo({ from: currentSlug, to: target.slug, direction }),
      );
    } catch {
      // why: ブラウザの設定によっては sessionStorage に触れるだけで例外になる
    }
  };

  const setCardStyle = (style: { transform: string; opacity: string; transition: string }) => {
    const card = spCardRef.current;
    if (!card) return;
    card.style.transform = style.transform;
    card.style.opacity = style.opacity;
    card.style.transition = style.transition;
  };

  const handleTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (!nav || !touch || !window.matchMedia(SP_QUERY).matches) return;
    if (event.target instanceof Element && event.target.closest("a, button")) return;
    swipeRef.current = { x: touch.clientX, y: touch.clientY, horizontal: null };
    setEnterDirection(null);
    setCardStyle({ transform: "", opacity: "", transition: "none" });
  };

  const handleTouchMove = (event: TouchEvent<HTMLElement>) => {
    const swipe = swipeRef.current;
    const touch = event.touches[0];
    if (!swipe || !touch) return;
    const dx = touch.clientX - swipe.x;
    if (swipe.horizontal === null)
      swipe.horizontal = swipeIsHorizontal(dx, touch.clientY - swipe.y);
    if (!swipe.horizontal || window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
    setCardStyle({ ...swipeCardStyle(dx), transition: "none" });
  };

  const handleTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const swipe = swipeRef.current;
    swipeRef.current = null;
    if (!swipe || !nav) return;
    const touch = event.changedTouches[0];
    const direction = touch && swipe.horizontal ? swipeDirection(touch.clientX - swipe.x) : null;
    if (direction === null) {
      setCardStyle({
        transform: "",
        opacity: "",
        transition: "transform .45s cubic-bezier(.2,.9,.25,1.15), opacity .3s",
      });
      return;
    }
    setCardStyle({ transform: "", opacity: "", transition: "" });
    const target = direction === 1 ? nav.next : nav.prev;
    remember(target, direction);
    router.push(target.href);
  };

  const enterClass =
    enterDirection === 1
      ? "politician-switch-in-r"
      : enterDirection === -1
        ? "politician-switch-in-l"
        : "";

  return (
    <section
      aria-label="議員情報"
      className="relative mx-4 max-[640px]:touch-pan-y min-[641px]:mx-[calc(3vw_+_20px)] min-[901px]:mx-[max(12px,calc(min(3vw,32px)_+_12px_-_max(0px,(100vw_-_1032px)_/_2)))] min-[1201px]:mx-0"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <div className="relative">
        {pcCard}
        <div ref={spCardRef} className={`min-[641px]:hidden ${enterClass}`}>
          {spCard}
        </div>

        {nav && (
          <>
            <Link
              href={nav.prev.href}
              onClick={() => remember(nav.prev, -1)}
              aria-label={`前の議員（${nav.prev.name}）の調研費へ`}
              title={`前の議員（${nav.prev.name}）の調研費へ`}
              className={`${NAV_BUTTON_CLASS} is-prev -left-6 min-[641px]:-left-5`}
            >
              <Chevron direction="prev" />
            </Link>
            <Link
              href={nav.next.href}
              onClick={() => remember(nav.next, 1)}
              aria-label={`次の議員（${nav.next.name}）の調研費へ`}
              title={`次の議員（${nav.next.name}）の調研費へ`}
              className={`${NAV_BUTTON_CLASS} is-next -right-6 min-[641px]:-right-5`}
            >
              <Chevron direction="next" />
            </Link>
          </>
        )}
      </div>

      {nav && (
        <div className="mt-3.5 flex h-6 items-center justify-center min-[641px]:hidden">
          <div aria-hidden="true" className="flex items-center gap-0.5">
            {nav.dots.map((dot) => {
              const on = dot.slug === activeDot;
              return (
                <span
                  key={dot.slug}
                  className={`flex h-6 items-center justify-center ${on ? "w-[30px]" : "w-5"}`}
                >
                  <span
                    className={`politician-switch-dot block h-1.5 rounded-full ${
                      on ? "w-[22px] bg-[#0F8472]" : "w-1.5 bg-[#0F8472]/25"
                    }`}
                  />
                </span>
              );
            })}
          </div>
          {position}
        </div>
      )}
    </section>
  );
}
