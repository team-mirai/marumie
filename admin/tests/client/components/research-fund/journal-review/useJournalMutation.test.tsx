/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { useJournalEdit } from "@/client/components/research-fund/journal-review/useJournalEdit";
import {
  type JournalTarget,
  useJournalMutation,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import type {
  JournalEdit,
  ReviewEntry,
} from "@/server/contexts/research-fund/domain/models/journal-review";
import { mutateJournalReview } from "@/server/contexts/research-fund/presentation/actions/manage-journal-review";

const mockRouter = { refresh: jest.fn(), push: jest.fn() };
jest.mock("next/navigation", () => ({ useRouter: () => mockRouter }));
jest.mock("sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/server/contexts/research-fund/presentation/actions/manage-journal-review", () => ({
  mutateJournalReview: jest.fn(),
}));

const mutate = mutateJournalReview as jest.Mock;
const target = { kind: "research-fund", politicianId: "3", bookId: "7" } as JournalTarget;
const entry = { id: "10", updatedAt: "v1" } as ReviewEntry;
const input = { description: "会議室代" } as JournalEdit;

beforeEach(() => jest.clearAllMocks());

describe("useJournalMutation", () => {
  const clearChecked = jest.fn();
  const setup = () => renderHook(() => useJournalMutation(target, clearChecked)).result;

  it("成功したら通知し、選択の解除と画面の更新をする", async () => {
    const result = setup();
    const onSuccess = jest.fn();
    await act(async () =>
      result.current.run({
        request: async () => ({ success: true as const, skipped: 2 }),
        notice: ({ skipped }) => ({
          message: "3件を確認済にしました",
          remaining: { count: skipped, note: `${skipped}件は残しました` },
          warning: "公開ページの更新に失敗しました",
        }),
        onSuccess,
        clearsChecked: true,
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("3件を確認済にしました（2件は残しました）", {
      description: undefined,
    });
    expect(toast.warning).toHaveBeenCalledWith("公開ページの更新に失敗しました");
    expect(onSuccess).toHaveBeenCalledWith({ success: true, skipped: 2 });
    expect(clearChecked).toHaveBeenCalledTimes(1);
    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
  });

  it("残った件数が 0 なら、残った件数を通知に書かない", async () => {
    const result = setup();
    await act(async () =>
      result.current.run({
        request: async () => ({ success: true as const }),
        notice: () => ({ message: "完了", remaining: { count: 0, note: "0件" } }),
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("完了", { description: undefined });
    expect(clearChecked).not.toHaveBeenCalled();
  });

  it("移動先があるときは、画面を更新せずに移動する", async () => {
    const result = setup();
    await act(async () =>
      result.current.run({
        request: async () => ({ success: true as const }),
        notice: () => ({ message: "完了" }),
        nextPath: "/scan",
      }),
    );
    expect(mockRouter.push).toHaveBeenCalledWith("/scan");
    expect(mockRouter.refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["却下", async () => ({ success: false as const, error: "公開中です" }), "公開中です"],
    [
      "通信の失敗",
      async () => {
        throw new Error("network");
      },
      "通信に失敗しました。再度お試しください",
    ],
  ])("%sのときは理由を通知し、選択も画面もそのままにする", async (_, request, message) => {
    const result = setup();
    const onSuccess = jest.fn();
    await act(async () =>
      result.current.run({
        request,
        notice: () => ({ message: "完了" }),
        onSuccess,
        clearsChecked: true,
      }),
    );
    expect((toast.error as jest.Mock).mock.calls.map(([text]) => text)).toEqual([message]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(clearChecked).not.toHaveBeenCalled();
    expect(mockRouter.refresh).not.toHaveBeenCalled();
  });
});

describe("useJournalEdit の保存", () => {
  const setup = () =>
    renderHook(() => useJournalEdit(useJournalMutation(target, jest.fn()), jest.fn())).result;

  it("立替者も変えたときは、保存後の版で立替者を保存し、1 つの通知にまとめる", async () => {
    mutate
      .mockResolvedValueOnce({ success: true, saved: { updatedAt: "v2" } })
      .mockResolvedValueOnce({ success: true, advance: { updated: 1, advancedBy: "秘書A" } });
    const result = setup();
    await act(async () => result.current.save(entry, input, true, "秘書A"));
    expect(mutate).toHaveBeenLastCalledWith("3", "7", {
      type: "set-advanced-by",
      targets: [{ id: "10", updatedAt: "v2" }],
      advancedBy: "秘書A",
    });
    expect((toast.success as jest.Mock).mock.calls.map(([text]) => text)).toEqual([
      "確認済にしました（立替者を「秘書A」にしました）",
    ]);
    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
  });

  it("立替者だけ保存できなかったときは、その旨を通知して画面を更新する", async () => {
    mutate
      .mockResolvedValueOnce({ success: true, saved: { updatedAt: "v2" } })
      .mockRejectedValueOnce(new Error("network"));
    const result = setup();
    await act(async () => result.current.save(entry, input, false, "秘書A"));
    expect(toast.error).toHaveBeenCalledWith(
      "仕訳は保存しましたが、立替者を保存できませんでした",
      { description: "通信に失敗しました。再度お試しください" },
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
  });

  it("仕訳を保存できなかったときは、立替者も保存していないことを添える", async () => {
    mutate.mockResolvedValueOnce({ success: false, error: "金額が不正です" });
    const result = setup();
    await act(async () => result.current.save(entry, input, false, "秘書A"));
    expect(toast.error).toHaveBeenCalledWith("金額が不正です", {
      description: "立替者の変更も保存していません",
    });
    expect(mutate).toHaveBeenCalledTimes(1);
  });
});
