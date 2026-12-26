/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import BalanceSnapshotsClient from "@/client/components/balance-snapshots/BalanceSnapshotsClient";
import { apiClient } from "@/client/lib/api-client";
import type { BalanceSnapshot } from "@/server/contexts/shared/domain/models/balance-snapshot";
import { createBalanceSnapshot } from "@/server/contexts/shared/presentation/actions/create-balance-snapshot";
import { deleteBalanceSnapshot } from "@/server/contexts/shared/presentation/actions/delete-balance-snapshot";

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("@/server/contexts/shared/presentation/actions/create-balance-snapshot", () => ({
  createBalanceSnapshot: jest.fn(),
}));
jest.mock("@/server/contexts/shared/presentation/actions/delete-balance-snapshot", () => ({
  deleteBalanceSnapshot: jest.fn(),
}));
jest.mock("@/client/lib/api-client", () => ({ apiClient: { getBalanceSnapshots: jest.fn() } }));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const create = createBalanceSnapshot as jest.Mock;
const remove = deleteBalanceSnapshot as jest.Mock;
const getSnapshots = apiClient.getBalanceSnapshots as jest.Mock;

const snapshot: BalanceSnapshot = {
  id: "1",
  political_organization_id: "10",
  snapshot_date: new Date("2025-03-31"),
  balance: 1234567,
  created_at: new Date("2025-04-01"),
  updated_at: new Date("2025-04-01"),
};
const withSnapshot = { snapshots: [snapshot], current: snapshot };
const empty = { snapshots: [], current: null };

const renderClient = async () => {
  await act(async () => {
    render(<BalanceSnapshotsClient readOnly={false} politicalOrganizationId="10" />);
  });
};

const submit = async () => {
  fireEvent.change(screen.getByLabelText(/残高日付/), { target: { value: "2025-03-31" } });
  fireEvent.change(screen.getByLabelText(/残高 \(円\)/), { target: { value: "1234567" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "残高を登録" }));
  });
};

const clickDelete = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "削除" }));
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  window.confirm = jest.fn(() => true);
});
afterEach(() => jest.restoreAllMocks());

const expectLoadFailure = () => {
  expect(screen.getByRole("alert").textContent).toContain(
    "残高スナップショットの一覧を取得できませんでした",
  );
  expect(screen.getByText("現在有効な残高を取得できませんでした")).toBeTruthy();
  expect(screen.queryByText(/残高スナップショット[はが]ありません/)).toBeNull();
};

describe("残高スナップショット一覧の取得", () => {
  it("失敗したら失敗を表示し、0 件とは表示しない", async () => {
    getSnapshots.mockRejectedValue(new Error("Failed to fetch"));
    await renderClient();

    expectLoadFailure();
  });

  it("0 件なら 0 件と表示し、失敗は表示しない", async () => {
    getSnapshots.mockResolvedValue(empty);
    await renderClient();

    expect(screen.getByText("残高スナップショットはありません")).toBeTruthy();
    expect(screen.getByText("残高スナップショットがありません")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("登録に成功したあとの再取得に失敗したら、登録の成功と取得の失敗を両方表示する", async () => {
    getSnapshots.mockResolvedValueOnce(withSnapshot).mockRejectedValueOnce(new Error("timeout"));
    create.mockResolvedValue({ success: true });
    await renderClient();

    await submit();

    expect(screen.getByRole("status").textContent).toBe(
      "残高スナップショットが正常に登録されました",
    );
    expectLoadFailure();
  });

  it("削除に成功したあとの再取得に失敗したら、削除の成功と取得の失敗を両方表示する", async () => {
    getSnapshots.mockResolvedValueOnce(withSnapshot).mockRejectedValueOnce(new Error("timeout"));
    remove.mockResolvedValue({ success: true });
    await renderClient();

    await clickDelete();

    expect(toast.success).toHaveBeenCalledWith("残高スナップショットを削除しました");
    expect(toast.error).not.toHaveBeenCalled();
    expectLoadFailure();
  });

  it("失敗したあとの再取得に成功したら、失敗の表示を消して一覧を表示する", async () => {
    getSnapshots.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(withSnapshot);
    create.mockResolvedValue({ success: true });
    await renderClient();

    await submit();

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("現在有効な残高を取得できませんでした")).toBeNull();
    expect(screen.getByRole("table").textContent).toContain("1,234,567");
  });
});

describe("残高スナップショットの登録", () => {
  it("成功したら成功を表示し、入力欄を空にして一覧に反映する", async () => {
    getSnapshots.mockResolvedValueOnce(empty).mockResolvedValueOnce(withSnapshot);
    create.mockResolvedValue({ success: true });
    await renderClient();
    expect(screen.queryByRole("table")).toBeNull();

    await submit();

    expect(create).toHaveBeenCalledWith({
      politicalOrganizationId: "10",
      snapshotDate: "2025-03-31",
      balance: 1234567,
    });
    expect(screen.getByRole("status").textContent).toBe(
      "残高スナップショットが正常に登録されました",
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByLabelText(/残高日付/) as HTMLInputElement).value).toBe("");
    expect(screen.getByRole("table").textContent).toContain("1,234,567");
  });

  it.each([
    [
      "サーバーが失敗を返した",
      () => create.mockResolvedValue({ success: false, error: "未来の日付は登録できません" }),
      "未来の日付は登録できません",
    ],
    [
      "呼び出し自体が失敗した",
      () => create.mockRejectedValue(new Error("Failed to fetch")),
      "残高スナップショットの登録に失敗しました",
    ],
  ])("%sら失敗を表示し、成功は表示せず、入力した値を残す", async (_, arrange, message) => {
    getSnapshots.mockResolvedValue(empty);
    arrange();
    await renderClient();

    await submit();

    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(screen.queryByRole("status")).toBeNull();
    expect((screen.getByLabelText(/残高日付/) as HTMLInputElement).value).toBe("2025-03-31");
    expect((screen.getByLabelText(/残高 \(円\)/) as HTMLInputElement).value).toBe("1234567");
  });

  it("失敗したあとに登録し直して成功したら、失敗の表示を消す", async () => {
    getSnapshots.mockResolvedValue(empty);
    create.mockResolvedValueOnce({ success: false, error: "失敗" });
    create.mockResolvedValueOnce({ success: true });
    await renderClient();

    await submit();
    await submit();

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
  });
});

describe("残高スナップショットの削除", () => {
  it("成功したら成功を表示し、一覧から消す", async () => {
    getSnapshots.mockResolvedValueOnce(withSnapshot).mockResolvedValueOnce(empty);
    remove.mockResolvedValue({ success: true });
    await renderClient();

    await clickDelete();

    expect(remove).toHaveBeenCalledWith("1");
    expect(toast.success).toHaveBeenCalledWith("残高スナップショットを削除しました");
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it.each([
    [
      "サーバーが失敗を返した",
      () => remove.mockResolvedValue({ success: false, error: "残高スナップショットの削除に失敗しました" }),
    ],
    ["呼び出し自体が失敗した", () => remove.mockRejectedValue(new Error("Failed to fetch"))],
  ])("%sら失敗を表示し、一覧に残す", async (_, arrange) => {
    getSnapshots.mockResolvedValue(withSnapshot);
    arrange();
    await renderClient();

    await clickDelete();

    expect(toast.error).toHaveBeenCalledWith("残高スナップショットの削除に失敗しました");
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("table").textContent).toContain("1,234,567");
    expect(screen.getByRole("button", { name: "削除" }).hasAttribute("disabled")).toBe(false);
  });

  it.each([
    ["古い内容で返って", (stale: PromiseWithResolvers<typeof empty>) => stale.resolve(empty)],
    ["失敗して", (stale: PromiseWithResolvers<typeof empty>) => stale.reject(new Error("timeout"))],
  ])("削除後の再取得が登録後の再取得より遅れて%sも、登録した行を残す", async (_, settle) => {
    const registered = { ...snapshot, id: "2", balance: 7654321 };
    const stale = Promise.withResolvers<typeof empty>();
    getSnapshots
      .mockResolvedValueOnce(withSnapshot)
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce({ snapshots: [registered], current: registered });
    remove.mockResolvedValue({ success: true });
    create.mockResolvedValue({ success: true });
    await renderClient();

    await clickDelete();
    await submit();
    expect(screen.getByRole("table").textContent).toContain("7,654,321");

    await act(async () => settle(stale));

    expect(getSnapshots).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("table").textContent).toContain("7,654,321");
  });
});
