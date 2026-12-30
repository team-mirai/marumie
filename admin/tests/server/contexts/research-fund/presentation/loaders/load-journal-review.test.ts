import { notFound } from "next/navigation";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";
import { ListDocumentMaskingsUsecase } from "@/server/contexts/research-fund/application/usecases/list-document-maskings-usecase";
import { ListJournalReviewUsecase } from "@/server/contexts/research-fund/application/usecases/list-journal-review-usecase";
import { findUnselectedJournalTarget, loadJournalReview, requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
jest.mock("next/navigation", () => ({ notFound: jest.fn(() => { throw new Error("NOT_FOUND"); }) }));
jest.mock("@/server/contexts/shared/presentation/loaders/load-admin-targets", () => ({ loadAdminTargets: jest.fn() }));
jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));
const target: AdminTarget = { kind: "research-fund", key: "book:1", name: "議員", year: 2026, politicianId: "2", bookId: "1", draftCount: 0 };
function select(currentTarget: AdminTarget | null) {
  jest.mocked(loadAdminTargets).mockResolvedValue({ targets: currentTarget ? [currentTarget] : [], currentTarget, choices: [], choiceGroups: [], currentChoice: null, cookieName: "admin-target-user" });
}
afterEach(() => jest.restoreAllMocks());
beforeEach(() => jest.clearAllMocks());
test.each([null, { ...target, bookId: "9" }, { ...target, politicianId: "9" },
  { kind: "political-organization", key: "org:1", name: "団体", year: 2026, organizationId: "1" } as AdminTarget])("対象が一致しなければ一覧を取得しない: %j", async currentTarget => {
  select(currentTarget);
  const list = jest.spyOn(ListJournalReviewUsecase.prototype, "execute");
  await expect(requireJournalTarget("2", "1")).resolves.toBeNull();
  await expect(loadJournalReview("2", "1")).rejects.toThrow("NOT_FOUND");
  expect(notFound).toHaveBeenCalled();
  expect(list).not.toHaveBeenCalled();
});
test("一致した帳簿の一覧と現在の対象を返す", async () => {
  select(target);
  const data = { entries: [], accounts: [], legalCategoryOverrideAllowed: false, advancers: [], payees: [], duplicates: {} };
  const list = jest.spyOn(ListJournalReviewUsecase.prototype, "execute").mockResolvedValue(data);
  const maskings = {
    "5": { documentId: "5", status: "succeeded" as const, error: null, regionCount: 2, regions: null, hasMaskedVersion: true, instruction: null, imageVersion: "v1", confirmation: null, revision: null },
  };
  const listMaskings = jest.spyOn(ListDocumentMaskingsUsecase.prototype, "execute").mockResolvedValue(maskings);
  await expect(loadJournalReview("2", "1")).resolves.toEqual({ ...data, maskings, target });
  expect(list).toHaveBeenCalledWith("1");
  expect(listMaskings).toHaveBeenCalledWith("1");
});
test("認証を含む対象取得の失敗時は一覧を取得しない", async () => {
  jest.mocked(loadAdminTargets).mockRejectedValue(new Error("auth"));
  const list = jest.spyOn(ListJournalReviewUsecase.prototype, "execute");
  await expect(loadJournalReview("2", "1")).rejects.toThrow("auth");
  expect(list).not.toHaveBeenCalled();
});

test("見られる帳簿のうち、いま選んでいないものだけを切り替え先として返す", async () => {
  const other: AdminTarget = { ...target, key: "book:9", bookId: "9" };
  select(target);
  const loaded = await loadAdminTargets();
  jest.mocked(loadAdminTargets).mockResolvedValue({ ...loaded, targets: [target, other] });
  await expect(findUnselectedJournalTarget("2", "9")).resolves.toEqual(other);
  await expect(findUnselectedJournalTarget("2", "1")).resolves.toBeNull();
  await expect(findUnselectedJournalTarget("3", "9")).resolves.toBeNull();
  await expect(findUnselectedJournalTarget("2", "404")).resolves.toBeNull();
});
