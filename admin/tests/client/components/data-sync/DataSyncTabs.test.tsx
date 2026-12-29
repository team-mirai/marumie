/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import type { DataSyncView } from "@/client/lib/data-sync-view";
import { DataSyncKindField, DataSyncTabs } from "@/client/components/data-sync/DataSyncTabs";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function view(value: DataSyncView) {
  return (
    <DataSyncTabs view={value}>
      <DataSyncKindField />
    </DataSyncTabs>
  );
}

function selectDirection(name: string) {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
}

function selectKind(name: string) {
  fireEvent.click(screen.getByRole("radio", { name }));
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("DataSyncTabs", () => {
  it("遷移が終わる前に続けて選んでも、先に選んだものを残した URL に移る", () => {
    render(view({ direction: "export", kind: "research-fund" }));

    selectDirection("取り込み");
    selectKind("政治資金");

    expect(push).toHaveBeenLastCalledWith("/data-sync?direction=import&kind=political-fund");
  });

  it("遷移が終わる前に操作を選び直すと、元の表示の URL に移る", () => {
    render(view({ direction: "export", kind: "research-fund" }));

    selectDirection("取り込み");
    expect(screen.getByRole("tab", { name: "取り込み", selected: true })).toBeTruthy();

    selectDirection("書き出し");
    expect(screen.getByRole("tab", { name: "書き出し", selected: true })).toBeTruthy();
    expect(push).toHaveBeenLastCalledWith("/data-sync?direction=export&kind=research-fund");
  });

  it("遷移が終わる前にデータの種類を選び直すと、元の表示の URL に移る", () => {
    render(view({ direction: "export", kind: "research-fund" }));

    selectKind("政治資金");
    expect(screen.getByRole("radio", { name: "政治資金", checked: true })).toBeTruthy();

    selectKind("調査研究費");
    expect(screen.getByRole("radio", { name: "調査研究費", checked: true })).toBeTruthy();
    expect(push).toHaveBeenLastCalledWith("/data-sync?direction=export&kind=research-fund");
  });

  it("戻る操作などで表示が変わったあとは、その表示を基に URL を組み立てる", () => {
    const { rerender } = render(
      view({ direction: "export", kind: "research-fund" }),
    );

    selectDirection("取り込み");
    rerender(view({ direction: "export", kind: "research-fund" }));
    rerender(view({ direction: "export", kind: "political-fund" }));
    selectKind("調査研究費");

    expect(push).toHaveBeenLastCalledWith("/data-sync?direction=export&kind=research-fund");
  });
});
