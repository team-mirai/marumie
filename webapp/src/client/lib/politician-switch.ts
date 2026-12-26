export type SwitchDirection = 1 | -1;

interface SwitchMemo {
  from: string;
  to: string;
  direction: SwitchDirection;
}

export const SWITCH_MEMO_KEY = "politician-switch";

const AXIS_SLOP = 8;
const SWIPE_THRESHOLD = 48;

export function swipeIsHorizontal(dx: number, dy: number): boolean | null {
  if (Math.abs(dx) <= AXIS_SLOP && Math.abs(dy) <= AXIS_SLOP) return null;
  return Math.abs(dx) > Math.abs(dy) * 1.2;
}

export function rubberBand(dx: number): number {
  return dx / (1 + Math.abs(dx) / 260);
}

export function swipeCardStyle(dx: number): { transform: string; opacity: string } {
  const r = rubberBand(dx);
  return {
    transform: `translate3d(${r}px,0,0) rotate(${r / 60}deg)`,
    opacity: String(1 - Math.min(Math.abs(r) / 400, 0.25)),
  };
}

export function swipeDirection(dx: number): SwitchDirection | null {
  if (Math.abs(dx) < SWIPE_THRESHOLD) return null;
  return dx < 0 ? 1 : -1;
}

export function serializeSwitchMemo(memo: SwitchMemo): string {
  return JSON.stringify(memo);
}

export function parseSwitchMemo(raw: string | null, currentSlug: string): SwitchMemo | null {
  if (!raw) return null;
  try {
    const memo: unknown = JSON.parse(raw);
    if (
      typeof memo === "object" &&
      memo !== null &&
      "from" in memo &&
      "to" in memo &&
      "direction" in memo &&
      typeof memo.from === "string" &&
      memo.to === currentSlug &&
      (memo.direction === 1 || memo.direction === -1)
    ) {
      return { from: memo.from, to: memo.to, direction: memo.direction };
    }
  } catch {}
  return null;
}
