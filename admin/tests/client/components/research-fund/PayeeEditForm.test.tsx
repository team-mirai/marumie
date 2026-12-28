/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { PayeeEditForm } from "@/client/components/research-fund/PayeeEditForm";
import { confirmLeavingUnsavedChanges } from "@/client/lib/unsaved-changes";
import { savePayee } from "@/server/contexts/research-fund/presentation/actions/manage-payees";

jest.mock("@/server/contexts/research-fund/presentation/actions/manage-payees", () => ({
  savePayee: jest.fn(),
}));
jest.mock("@/server/contexts/report/presentation/actions/search-counterpart-address", () => ({
  searchCounterpartAddressAction: jest.fn(),
}));
jest.mock("@/server/contexts/research-fund/presentation/actions/search-payee-address", () => ({
  searchPayeeAddress: jest.fn(),
}));
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const payee = {
  id: "1",
  name: "A",
  postalCode: null,
  address: null,
  invoiceRegistrationNumber: null,
} as unknown as Parameters<typeof PayeeEditForm>[0]["payee"];

it.each([
  [{ success: true, payee }, true],
  [{ success: false, error: "保存に失敗しました" }, false],
])("保存値が変わらない入力でも、保存できたときだけ未保存の扱いをやめる（%j）", async (result, leavable) => {
  window.confirm = jest.fn(() => false);
  (savePayee as jest.Mock).mockResolvedValue(result);
  render(
    <PayeeEditForm
      payee={payee}
      usageCount={0}
      target={{
        kind: "research-fund",
        key: "book:7",
        name: "議員",
        year: 2026,
        politicianId: "3",
        bookId: "7",
        draftCount: 0,
      }}
    />,
  );
  fireEvent.change(screen.getByLabelText(/^名称/), { target: { value: "A " } });
  expect(confirmLeavingUnsavedChanges()).toBe(false);

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
  });

  expect(confirmLeavingUnsavedChanges()).toBe(leavable);
});
