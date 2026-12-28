/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { JournalReview } from "@/client/components/research-fund/JournalReview";
import type { JournalTarget } from "@/client/components/research-fund/journal-review/useJournalMutation";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";

jest.mock(
  "@phosphor-icons/react/dist/ssr",
  () => new Proxy({}, { get: (_, name) => (name === "__esModule" ? false : () => null) }),
);
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }));
jest.mock("@/client/components/research-fund/JournalEditor", () => ({ JournalEditor: () => null }));
jest.mock("@/client/components/research-fund/ReceiptReviewDialog", () => ({
  ReceiptReviewDialog: () => null,
}));
jest.mock("@/client/components/research-fund/PayeeLinkDialog", () => ({
  PayeeLinkDialog: () => null,
}));
jest.mock("@/server/contexts/research-fund/presentation/actions/manage-journal-review", () => ({
  mutateJournalReview: jest.fn(),
}));
jest.mock("@/server/contexts/research-fund/presentation/actions/attach-journal-document", () => ({
  attachJournalDocument: jest.fn(),
}));
jest.mock("@/server/contexts/research-fund/presentation/actions/replace-journal-document", () => ({
  replaceJournalDocument: jest.fn(),
}));
jest.mock("@/server/contexts/research-fund/presentation/actions/reread-scan-documents", () => ({
  rereadScanDocuments: jest.fn(),
}));

const entry = (id: string, description: string): ReviewEntry => ({
  id,
  description,
  entryDate: "2025-08-01",
  amount: 3000,
  accountKey: "printing",
  note: "",
  memo: "",
  status: "approved",
  source: "manual",
  documentId: null,
  splitGroup: null,
  updatedAt: "v1",
  model: null,
  promptVersion: null,
  advancedBy: "秘書A",
  settledAt: null,
  payeeId: null,
  payeeLinkSource: null,
  receiptAbsent: false,
  receiptAbsenceReason: null,
  receiptNumber: null,
  issuer: null,
  legalCategoryOverride: null,
});

const originalResizeObserver = globalThis.ResizeObserver;
const originalCss = globalThis.CSS;
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.CSS = { escape: (value: string) => value } as typeof CSS;
});
afterAll(() => {
  globalThis.ResizeObserver = originalResizeObserver;
  globalThis.CSS = originalCss;
});

const selectedEntryId = () =>
  document.querySelector('tr[aria-selected="true"]')?.getAttribute("data-entry-id");

function pressArrowDownOutsideDialog() {
  act(() => (document.activeElement as HTMLElement | null)?.blur());
  expect(document.activeElement).toBe(document.body);
  fireEvent.keyDown(document.body, { key: "ArrowDown" });
}

beforeEach(() => {
  render(
    <JournalReview
      entries={[entry("1", "会議室の利用料"), entry("2", "資料の印刷代")]}
      accounts={[]}
      legalCategoryOverrideAllowed={false}
      advancers={[]}
      payees={[]}
      duplicates={{}}
      maskings={{}}
      target={{ politicianId: "3", bookId: "7", name: "テスト議員", year: 2025 } as JournalTarget}
    />,
  );
  expect(selectedEntryId()).toBe("1");
});

describe("JournalReview の矢印キー", () => {
  it("ダイアログを開いていないときは、次の仕訳へ移動する", () => {
    pressArrowDownOutsideDialog();
    expect(selectedEntryId()).toBe("2");
  });

  it.each([
    ["立替者をまとめて設定", "立替者をまとめて設定しますか？"],
    ["まとめて精算", "選んだ立替を精算済にしますか？"],
  ])("「%s」のダイアログを開いている間は、フォーカスが外れていても移動しない", (action, title) => {
    fireEvent.click(screen.getByRole("checkbox", { name: "会議室の利用料を選択" }));
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(screen.getByRole("dialog", { name: title })).toBeTruthy();
    pressArrowDownOutsideDialog();
    expect(selectedEntryId()).toBe("1");
  });
});
