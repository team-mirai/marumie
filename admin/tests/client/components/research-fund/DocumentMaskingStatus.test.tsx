/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { DocumentMaskingStatus } from "@/client/components/research-fund/DocumentMaskingStatus";
import type { DocumentMasking } from "@/server/contexts/research-fund/domain/models/document-masking";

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

function renderStatus(overrides: Partial<DocumentMasking> = {}) {
  render(
    <DocumentMaskingStatus
      target={{ politicianId: "p1", bookId: "12" }}
      documentId="9"
      masking={{ ...masking, ...overrides }}
    />,
  );
}

it("作成済みなら、公開領収書を開くリンクを出し、「再作成する」は出さない", () => {
  renderStatus();

  expect(screen.getByText("作成済み")).toBeTruthy();
  expect(screen.getByRole("link", { name: "開く" }).getAttribute("href")).toContain(
    "version=masked",
  );
  expect(screen.queryByRole("button", { name: "再作成する" })).toBeNull();
});

it("作成に失敗したら、理由と「再作成する」を出し、開くリンクは出さない", () => {
  renderStatus({ status: "failed", error: "読み取れませんでした", hasMaskedVersion: false });

  expect(screen.getByText("失敗")).toBeTruthy();
  expect(screen.getByText("読み取れませんでした")).toBeTruthy();
  expect(screen.getByRole("button", { name: "再作成する" })).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
});
