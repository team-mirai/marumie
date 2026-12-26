import "client-only";

import { type RefObject, useCallback, useEffect, useRef } from "react";
import { anchoredSheetMarginTop, collapsedSheetMarginBottom } from "@/client/lib/wallet-deck";

const DURATION = 560;
const REMOVE_CLOSED_SHEET_AT = DURATION + 16;
const CLEAR_MORPH_STYLES_AT = DURATION + 40;
const REALIGN_AFTER_CLOSE_AT = DURATION + 60;
const EASING = "cubic-bezier(.22,1,.36,1)";
const CARD_PROPS = ["height", "margin-top", "padding-top", "padding-bottom"];
const SHEET_PROPS = ["height", "margin-top", "margin-bottom"];
const USER_SCROLL_EVENTS = ["touchstart", "touchmove", "wheel", "keydown"] as const;

type Geometry = Record<string, string>;

interface Pending {
  slug: string;
  opening: boolean;
  reduce: boolean;
  anchorTop: number | null;
  cards: Map<string, Geometry>;
  onClosed: () => void;
}

function cardGeometry(el: HTMLElement): Geometry {
  const style = getComputedStyle(el);
  return {
    // why: getBoundingClientRect の高さは、押したときの縮み（transform）を含んでしまう
    height: `${el.offsetHeight}px`,
    "margin-top": style.marginTop,
    "padding-top": style.paddingTop,
    "padding-bottom": style.paddingBottom,
  };
}

function px(value: number): string {
  return `${value}px`;
}

export function useWalletMorph(listRef: RefObject<HTMLElement | null>) {
  const pending = useRef<Pending | null>(null);
  const cleanups = useRef<(() => void)[]>([]);

  const cancel = useCallback(() => {
    const running = cleanups.current;
    cleanups.current = [];
    for (const cleanup of running) cleanup();
  }, []);

  useEffect(() => cancel, [cancel]);

  const prepare = useCallback(
    (slug: string, opening: boolean, onClosed: () => void): boolean => {
      const root = listRef.current;
      const anchor = root?.querySelector<HTMLElement>(`[data-wallet-card="${slug}"]`);
      const anchorTopBeforeCancel = anchor ? anchor.getBoundingClientRect().top : null;
      cancel();
      if (!root) return false;
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const cards = new Map<string, Geometry>();
      for (const card of root.querySelectorAll<HTMLElement>("[data-wallet-card]")) {
        cards.set(card.dataset.walletCard ?? "", cardGeometry(card));
      }
      pending.current = {
        slug,
        opening,
        reduce,
        anchorTop: anchorTopBeforeCancel,
        cards,
        onClosed,
      };
      return !reduce;
    },
    [cancel, listRef],
  );

  const run = useCallback(() => {
    const p = pending.current;
    pending.current = null;
    const root = listRef.current;
    if (!p || !root) return;
    const list = cleanups.current;

    let userMoved = false;
    const onUser = () => {
      userMoved = true;
    };
    for (const type of USER_SCROLL_EVENTS) {
      window.addEventListener(type, onUser, { passive: true, capture: true });
    }
    const unlisten = () => {
      for (const type of USER_SCROLL_EVENTS) {
        window.removeEventListener(type, onUser, { capture: true });
      }
    };
    const anchor = root.querySelector<HTMLElement>(`[data-wallet-card="${p.slug}"]`);
    const keep = () => {
      if (userMoved || !anchor || p.anchorTop === null) return;
      const diff = anchor.getBoundingClientRect().top - p.anchorTop;
      if (Math.abs(diff) > 0.5) window.scrollBy(0, diff);
    };

    if (p.reduce) {
      keep();
      requestAnimationFrame(() => {
        keep();
        unlisten();
      });
      return;
    }

    const morph = (
      el: HTMLElement,
      props: string[],
      from: Geometry,
      to: Geometry,
      fade?: "in" | "out",
    ) => {
      const set = (prop: string, value: string) => el.style.setProperty(prop, value, "important");
      set("transition", "none");
      for (const prop of props) set(prop, from[prop]);
      if (fade) set("opacity", fade === "in" ? "0" : "1");
      el.getBoundingClientRect();
      const transitions = props.map((prop) => `${prop} ${DURATION}ms ${EASING}`);
      if (fade) {
        transitions.push(
          `opacity ${Math.round(DURATION * (fade === "in" ? 0.9 : 0.55))}ms ${EASING}`,
        );
      }
      set("transition", transitions.join(","));
      for (const prop of props) set(prop, to[prop]);
      if (fade) set("opacity", fade === "in" ? "1" : "0");
      const done = () => {
        for (const prop of [...props, "transition", "opacity", "overflow"]) {
          el.style.removeProperty(prop);
        }
      };
      const timer = setTimeout(done, CLEAR_MORPH_STYLES_AT);
      list.push(() => {
        clearTimeout(timer);
        done();
      });
    };

    const cards = [...root.querySelectorAll<HTMLElement>("[data-wallet-card]")].map((card) => ({
      card,
      slug: card.dataset.walletCard ?? "",
      after: cardGeometry(card),
    }));
    for (const { card, slug, after } of cards) {
      const before = p.cards.get(slug);
      if (before && CARD_PROPS.some((prop) => before[prop] !== after[prop])) {
        morph(card, CARD_PROPS, before, after);
      }
    }

    const cardBefore = Number.parseFloat(p.cards.get(p.slug)?.height ?? "0");
    const tapped = cards.find((item) => item.slug === p.slug);
    const cardAfter = tapped ? Number.parseFloat(tapped.after.height) : cardBefore;
    const sheet = root.querySelector<HTMLElement>(`[data-wallet-sheet="${p.slug}"]`);
    if (sheet) {
      const style = getComputedStyle(sheet);
      const minHeight =
        Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
      const marginTop = Number.parseFloat(style.marginTop);
      const full = {
        height: px(sheet.offsetHeight),
        "margin-top": style.marginTop,
        "margin-bottom": style.marginBottom,
      };
      sheet.style.setProperty("overflow", "hidden", "important");
      if (p.opening) {
        const startTop = anchoredSheetMarginTop(marginTop, cardAfter, cardBefore);
        morph(
          sheet,
          SHEET_PROPS,
          {
            height: px(minHeight),
            "margin-top": px(startTop),
            "margin-bottom": px(collapsedSheetMarginBottom(startTop, minHeight)),
          },
          full,
          "in",
        );
      } else {
        const endTop = anchoredSheetMarginTop(marginTop, cardBefore, cardAfter);
        morph(
          sheet,
          SHEET_PROPS,
          full,
          {
            height: px(minHeight),
            "margin-top": px(endTop),
            "margin-bottom": px(collapsedSheetMarginBottom(endTop, minHeight)),
          },
          "out",
        );
      }
    }
    if (!p.opening) {
      const timer = setTimeout(p.onClosed, REMOVE_CLOSED_SHEET_AT);
      list.push(() => {
        clearTimeout(timer);
        p.onClosed();
      });
    }

    // why: 閉じる動きの間に毎フレーム補正すると、ブラウザの描画とスクロールのタイミングがずれてガタつく
    if (!p.opening) {
      const timer = setTimeout(() => {
        keep();
        unlisten();
      }, REALIGN_AFTER_CLOSE_AT);
      list.push(() => {
        clearTimeout(timer);
        unlisten();
      });
      return;
    }
    let stopped = false;
    const end = performance.now() + DURATION + 80;
    const loop = () => {
      if (stopped) return;
      keep();
      if (performance.now() < end && !userMoved) requestAnimationFrame(loop);
      else unlisten();
    };
    requestAnimationFrame(loop);
    keep();
    list.push(() => {
      stopped = true;
      unlisten();
    });
  }, [listRef]);

  return { prepare, run };
}
