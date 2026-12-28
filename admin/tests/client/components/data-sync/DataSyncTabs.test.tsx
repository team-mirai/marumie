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
