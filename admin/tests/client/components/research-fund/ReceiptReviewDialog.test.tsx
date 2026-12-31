/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { ReceiptReviewDialog } from "@/client/components/research-fund/ReceiptReviewDialog";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import { requestDocumentMaskingRevision } from "@/server/contexts/research-fund/presentation/actions/manage-document-masking";

const refresh = jest.fn();
jest.mock(
  "@phosphor-icons/react/dist/ssr",
  () => new Proxy({}, { get: (_, name) => (name === "__esModule" ? false : () => null) }),
);
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
jest.mock("@/server/contexts/research-fund/presentation/actions/manage-document-masking", () => ({
  confirmDocumentMasking: jest.fn(),
  requestDocumentMasking: jest.fn(),
  requestDocumentMaskingRevision: jest.fn(),
  unconfirmDocumentMasking: jest.fn(),
}));

const requestRevision = jest.mocked(requestDocumentMaskingRevision);
const done: DocumentMasking = {
  documentId: "a",
  status: "succeeded",
  error: null,
  regionCount: 0,
  regions: [],
  hasMaskedVersion: true,
  instruction: "以前の指示",
  imageVersion: "v1",
  confirmation: null,
  revision: null,
};
const scratch: DocumentMasking = { ...done, status: "pending", regions: null, instruction: null };
const revising: DocumentMasking = {
  ...done,
  status: "pending",
  revision: { instruction: "住所をマスクする", outcome: { kind: "requested" } },
};

const onMove = jest.fn();
const target = { politicianId: "3", bookId: "7" };
const dialog = (masking: DocumentMasking, index = 0) => (
  <ReceiptReviewDialog
    session={{ documentIds: index === 0 ? ["a", "b"] : ["b", "a"], index, entryId: "1" }}
    entries={[]}
    maskings={{ a: masking, b: { ...done, documentId: "b" } }}
    payeeNames={new Map()}
    target={target}
    onMove={onMove}
    onClose={jest.fn()}
  />
);
const maskedPane = () => within(screen.getByRole("region", { name: "公開領収書" }));
const input = () => screen.queryByRole("textbox", { name: "修正内容" });

async function submit(instruction: string) {
  fireEvent.click(screen.getByRole("button", { name: "マスク箇所を修正する" }));
  fireEvent.change(screen.getByRole("textbox", { name: "修正内容" }), { target: { value: instruction } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "マスクを作り直す" }));
  });
}

const originalFetch = globalThis.fetch;
beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = jest.fn(() => new Promise<Response>(() => {}));
  requestRevision.mockResolvedValue({ success: true, cacheWarning: null });
});
afterEach(() => {
  jest.useRealTimers();
  globalThis.fetch = originalFetch;
});

it.each([
  ["途中の領収書で内容あり", 0, "住所をマスクする"],
  ["途中の領収書で空", 0, ""],
  ["最後の領収書で空白だけ", 1, "  "],
])("%s でも、同じボタンで作り直しを頼み、入力欄を閉じて同じ領収書に留まる", async (_, index, instruction) => {
  render(dialog(done, index));
  await submit(instruction);
  expect(requestRevision).toHaveBeenCalledWith("3", "7", "a", "v1", instruction);
  expect(input()).toBeNull();
  expect(onMove).not.toHaveBeenCalled();
});

it("受け付けに失敗したら、入力した内容を残して理由を出す", async () => {
  requestRevision.mockResolvedValue({ success: false, error: "受け付けられません" });
  render(dialog(done));
  await submit("住所をマスクする");
  expect((input() as HTMLTextAreaElement).value).toBe("住所をマスクする");
  expect(screen.getByRole("alert").textContent).toContain("受け付けられません");
  expect(onMove).not.toHaveBeenCalled();
});

it.each([
  ["修正の順番待ち", revising],
  ["修正中", { ...revising, status: "running" as const }],
  ["最初からの順番待ち", scratch],
  ["最初から作成中", { ...scratch, status: "running" as const }],
])("%s は「生成中」を出し、画面を読み直し続け、終わると確認できる状態に変わる", (_, masking) => {
  jest.useFakeTimers();
  const { rerender } = render(dialog(masking));
  expect(maskedPane().getByRole("status").textContent).toContain("生成中");
  act(() => jest.advanceTimersByTime(5000));
  expect(refresh).toHaveBeenCalledTimes(1);

  rerender(dialog({ ...done, imageVersion: "v2" }));
  expect(maskedPane().queryByText("生成中")).toBeNull();
  expect(screen.getByRole("button", { name: "マスク箇所を修正する" })).toBeTruthy();
});

it("最初からの作り直しに失敗したら、理由と再作成するボタンを出す", () => {
  render(dialog({ ...scratch, status: "failed", error: "読み取れません" }));
  expect(maskedPane().getByText("読み取れません")).toBeTruthy();
  expect(maskedPane().getByRole("button", { name: "再作成する" })).toBeTruthy();
});

it("修正箇所を特定できなかったら、その旨を出し、もう一度修正できる", () => {
  render(dialog({ ...done, revision: { instruction: "そこ", outcome: { kind: "unresolved" } } }));
  expect(screen.getByText(/修正箇所を特定できませんでした/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "マスク箇所を修正する" })).toBeTruthy();
});
