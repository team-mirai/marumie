// why: ブラウザによっては、フォーカス中の数値の入力欄の上でホイールを回すと値が増減する
export function blurFocusedNumberInputOnWheel(event: Pick<WheelEvent, "target">): void {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (target.type !== "number") return;
  if (target.ownerDocument.activeElement !== target) return;
  target.blur();
}
