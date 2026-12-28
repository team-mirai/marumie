/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { DataSyncTabs } from "@/client/components/data-sync/DataSyncTabs";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function select(name: string) {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("DataSyncTabs", () => {
  it("遷移が終わる前に続けて選んでも、先に選んだタブを残した URL に移る", () => {
    render(<DataSyncTabs view={{ direction: "export", kind: "research-fund" }} />);

    select("取り込み");
    select("政治資金");

    expect(push).toHaveBeenLastCalledWith("/data-sync?direction=import&kind=political-fund");
  });

  it.each([
    ["取り込み", "書き出し"],
    ["政治資金", "調査研究費"],
  ])("遷移が終わる前に「%s」から「%s」に選び直すと、元の表示の URL に移る", (first, original) => {
    render(<DataSyncTabs view={{ direction: "export", kind: "research-fund" }} />);

    select(first);
    expect(screen.getByRole("tab", { name: first }).getAttribute("aria-selected")).toBe("true");

    select(original);
    expect(screen.getByRole("tab", { name: original }).getAttribute("aria-selected")).toBe("true");
    expect(push).toHaveBeenLastCalledWith("/data-sync?direction=export&kind=research-fund");
  });

  it("戻る操作などで表示が変わったあとは、その表示を基に URL を組み立てる", () => {
    const { rerender } = render(
      <DataSyncTabs view={{ direction: "export", kind: "research-fund" }} />,
    );

    select("取り込み");
    rerender(<DataSyncTabs view={{ direction: "export", kind: "research-fund" }} />);
    rerender(<DataSyncTabs view={{ direction: "export", kind: "political-fund" }} />);
    select("調査研究費");

    expect(push).toHaveBeenLastCalledWith("/data-sync?direction=export&kind=research-fund");
  });
});
