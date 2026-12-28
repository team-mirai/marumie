import { ConfirmDocumentMaskingUsecase } from "@/server/contexts/research-fund/application/usecases/confirm-document-masking-usecase";
import { UnconfirmDocumentMaskingUsecase } from "@/server/contexts/research-fund/application/usecases/unconfirm-document-masking-usecase";
import { DocumentImageVersion } from "@/server/contexts/research-fund/domain/models/document-image-version";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

const repository = {
  findImages: jest.fn(),
  confirm: jest.fn(),
  unconfirm: jest.fn(),
} as unknown as jest.Mocked<DocumentMaskingRepository>;
const images = { storageKey: "original", mime: "image/png", maskedKey: "masked", status: "succeeded" as const };
const now = new Date("2026-12-28T00:00:00.000Z");
const input = {
  bookId: "12",
  documentId: "42",
  imageVersion: DocumentImageVersion.of(images),
  userId: "user",
  now,
};
const messageOf = (result: Awaited<ReturnType<ConfirmDocumentMaskingUsecase["execute"]>>) =>
  result.status === "invalid" ? result.errors[0].message : null;

beforeEach(() => {
  jest.resetAllMocks();
  repository.findImages.mockResolvedValue(images);
  repository.confirm.mockResolvedValue(true);
});

describe("ConfirmDocumentMaskingUsecase", () => {
  const usecase = new ConfirmDocumentMaskingUsecase(repository);

  it("見ていた画像に対する記録として、確認した人と日時を保存する", async () => {
    expect((await usecase.execute(input)).status).toBe("valid");
    expect(repository.confirm).toHaveBeenCalledWith({
      bookId: "12",
      documentId: "42",
      images,
      userId: "user",
      confirmedAt: now,
    });
  });

  it.each([
    ["公開領収書が作り直された", { ...images, maskedKey: "remade" }],
    ["書類が差し替えられた", { ...images, storageKey: "replaced", maskedKey: null, status: "pending" as const }],
  ])("見ている間に%sら、確認済みにせず読み直すよう伝える", async (_, current) => {
    repository.findImages.mockResolvedValue(current);

    expect(messageOf(await usecase.execute(input))).toContain("読み直して");
    expect(repository.confirm).not.toHaveBeenCalled();
  });

  it("照合してから保存するまでの間に置き換わっても、読み直すよう伝える", async () => {
    repository.confirm.mockResolvedValue(false);

    expect(messageOf(await usecase.execute(input))).toContain("読み直して");
  });

  it("作り直しを待っている書類は確認済みにできない", async () => {
    repository.findImages.mockResolvedValue({ ...images, status: "pending" });

    expect((await usecase.execute(input)).status).toBe("invalid");
    expect(repository.confirm).not.toHaveBeenCalled();
  });

  it("帳簿に無い書類は確認済みにできない", async () => {
    repository.findImages.mockResolvedValue(null);

    expect(messageOf(await usecase.execute(input))).toBe("書類が見つかりません");
  });
});

describe("UnconfirmDocumentMaskingUsecase", () => {
  const usecase = new UnconfirmDocumentMaskingUsecase(repository);

  it.each([
    [true, null],
    [false, "書類が見つかりません"],
  ])("未確認に戻す（書類があるか: %p）", async (found, message) => {
    repository.unconfirm.mockResolvedValue(found);

    expect(messageOf(await usecase.execute({ bookId: "12", documentId: "42" }))).toBe(message);
    expect(repository.unconfirm).toHaveBeenCalledWith("12", "42");
  });
});
