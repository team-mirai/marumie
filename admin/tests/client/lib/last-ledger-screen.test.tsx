/**
 * @jest-environment jsdom
 */
import { renderHook } from "@testing-library/react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLastLedgerScreen } from "@/client/lib/last-ledger-screen";

jest.mock("next/navigation", () => ({ usePathname: jest.fn(), useSearchParams: jest.fn() }));

function visit(screen: string) {
  const [pathname, search] = screen.split("?");
  (usePathname as jest.Mock).mockReturnValue(pathname);
  (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(search));
}

describe("useLastLedgerScreen", () => {
  beforeEach(() => sessionStorage.clear());

  it("全体の管理の中を移っても、入る前に見ていた帳簿の画面を絞り込みごと覚えている", () => {
    visit("/transactions?page=2");
    const { result, rerender } = renderHook(() => useLastLedgerScreen("key"));
    for (const screen of ["/politicians", "/users", "/"]) {
      visit(screen);
      rerender();
      expect(result.current).toBe("/transactions?page=2");
    }
  });

  it("再読み込みしても覚えている", () => {
    visit("/politicians/3/books");
    renderHook(() => useLastLedgerScreen("key")).unmount();
    visit("/users");
    expect(renderHook(() => useLastLedgerScreen("key")).result.current).toBe(
      "/politicians/3/books",
    );
  });

  it("直接開いたときと、別のサイトの URL が入っていたときは、覚えている画面が無い", () => {
    visit("/users");
    expect(renderHook(() => useLastLedgerScreen("key")).result.current).toBeNull();
    sessionStorage.setItem("key", "https://evil.example/transactions");
    expect(renderHook(() => useLastLedgerScreen("key")).result.current).toBeNull();
  });
});
