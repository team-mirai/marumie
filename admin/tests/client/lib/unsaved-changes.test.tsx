/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import {
  confirmLeavingUnsavedChanges,
  forgetUnsavedChanges,
  useUnsavedInput,
} from "@/client/lib/unsaved-changes";

function leavePage(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return !event.defaultPrevented;
}

beforeEach(() => {
  window.confirm = jest.fn(() => false);
});

test("入力を変えると移動の前に確かめ、元に戻すと確かめない", () => {
  const { rerender, unmount } = renderHook(({ input }) => useUnsavedInput(input), {
    initialProps: { input: "a" },
  });
  expect(confirmLeavingUnsavedChanges()).toBe(true);
  expect(leavePage()).toBe(true);

  rerender({ input: "b" });
  expect(confirmLeavingUnsavedChanges()).toBe(false);
  expect(leavePage()).toBe(false);

  rerender({ input: "a" });
  expect(confirmLeavingUnsavedChanges()).toBe(true);
  expect(leavePage()).toBe(true);
  unmount();
});

test("保存した入力は未保存として扱わない", () => {
  const { result, rerender, unmount } = renderHook(({ input }) => useUnsavedInput(input), {
    initialProps: { input: "a" },
  });
  rerender({ input: "b" });
  act(() => result.current.markSaved());
  expect(confirmLeavingUnsavedChanges()).toBe(true);
  unmount();
});

test("保存のときに整えられた値を基準にすると、その値を未保存として扱わない", () => {
  const { result, rerender, unmount } = renderHook(({ input }) => useUnsavedInput(input), {
    initialProps: { input: "a" },
  });
  rerender({ input: " b " });
  act(() => result.current.markSaved("b"));
  rerender({ input: "b" });
  expect(confirmLeavingUnsavedChanges()).toBe(true);
  rerender({ input: " b " });
  expect(confirmLeavingUnsavedChanges()).toBe(false);
  unmount();
});

test("破棄すると決めた後は、ブラウザの確認を重ねて出さない", () => {
  const { rerender, unmount } = renderHook(({ input }) => useUnsavedInput(input), {
    initialProps: { input: "a" },
  });
  rerender({ input: "b" });
  forgetUnsavedChanges();
  expect(leavePage()).toBe(true);
  unmount();
});

test("画面を離れたフォームの変更は残らない", () => {
  const { rerender, unmount } = renderHook(({ input }) => useUnsavedInput(input), {
    initialProps: { input: "a" },
  });
  rerender({ input: "b" });
  unmount();
  expect(confirmLeavingUnsavedChanges()).toBe(true);
});
