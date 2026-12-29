/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { JournalReceiptRow } from "@/client/components/research-fund/JournalReceiptRow";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";

jest.mock(
  "@phosphor-icons/react/dist/ssr",
  () => new Proxy({}, { get: (_, name) => (name === "__esModule" ? false : () => null) }),
);
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock(
  "@/server/contexts/research-fund/presentation/actions/manage-document-masking",
  () => ({ requestDocumentMasking: jest.fn() }),
);

const masking: DocumentMasking = {
  documentId: "9",
  status: "succeeded",
  error: null,
  regionCount: 3,
  regions: [],
  hasMaskedVersion: true,
  instruction: null,
  imageVersion: "v1",
  confirmation: null,
  revision: null,
};

function renderRow(overrides: Partial<DocumentMasking> = {}, documentId: string | null = "9") {
  const onCompare = jest.fn();
  render(
    <JournalReceiptRow
      entry={{ id: "1", documentId, status: "approved" } as ReviewEntry}
      target={{ politicianId: "p1", bookId: "12" }}
      masking={{ ...masking, ...overrides }}
      onCompare={onCompare}
    />,
  );
  return onCompare;
}

it("縮小画像はマスクした画像の 1 ページ目で、押すと確認画面を開く", () => {
  const onCompare = renderRow();

  const image = screen.getByAltText("公開領収書の 1 ページ目");
  expect(image.getAttribute("src")).toContain("/pages/1?");
  expect(image.getAttribute("src")).toContain("version=masked");
  fireEvent.click(image);
  expect(onCompare).toHaveBeenCalledTimes(1);
  expect(screen.getByText("公開しても「準備中」と表示")).toBeTruthy();
});

it("縮小画像を読み込めなければ空枠にする", () => {
  renderRow();
  fireEvent.error(screen.getByAltText("公開領収書の 1 ページ目"));

  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByTitle("縮小画像を表示できませんでした")).toBeTruthy();
});

it("作成に失敗した書類は、空枠と理由と「再作成する」を出す", () => {
  const onCompare = renderRow({
    status: "failed",
    error: "読み取れませんでした",
    hasMaskedVersion: false,
  });

  fireEvent.click(screen.getByTitle("公開領収書はまだありません"));
  expect(onCompare).toHaveBeenCalledTimes(1);
  expect(screen.getByText("読み取れませんでした")).toBeTruthy();
  expect(screen.getByRole("button", { name: "再作成する" })).toBeTruthy();
});

it("確認済みの印に、確認した日と人を添える", () => {
  renderRow({
    confirmation: { confirmedAt: "2026-10-02T03:00:00.000Z", confirmedBy: "foo@example.com" },
  });

  expect(screen.getByTitle("2026.10.02 foo@example.com が確認").textContent).toBe("確認済み");
});

it("書類の無い仕訳では「書類なし」とだけ出す", () => {
  renderRow({}, null);

  expect(screen.getByText("書類なし")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByText(/準備中/)).toBeNull();
});
