import { RequestDocumentMaskingRevisionUsecase } from "@/server/contexts/research-fund/application/usecases/request-document-masking-revision-usecase";
import { DocumentImageVersion } from "@/server/contexts/research-fund/domain/models/document-image-version";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import { RF_ERROR_CODES } from "@/server/contexts/research-fund/domain/types/validation";

const repository = {
  findRevisable: jest.fn(),
  requestRevision: jest.fn(),
  request: jest.fn(),
} as unknown as jest.Mocked<DocumentMaskingRepository>;
const usecase = new RequestDocumentMaskingRevisionUsecase(repository);
const images = { storageKey: "original", mime: "image/png", maskedKey: "masked", status: "succeeded" as const };
const imageVersion = DocumentImageVersion.of(images);
const input = { bookId: "12", documentId: "42", imageVersion, instruction: " 合計金額のマスクを解除する " };

beforeEach(() => {
  jest.resetAllMocks();
  repository.findRevisable.mockResolvedValue({ images, hasRegions: true });
  repository.requestRevision.mockResolvedValue(true);
  repository.request.mockResolvedValue({ requested: true });
});

it("見ていた公開領収書を、修正内容を添えて修正待ちにする", async () => {
  expect(await usecase.execute(input)).toEqual({ status: "valid", value: undefined });
  expect(repository.requestRevision).toHaveBeenCalledWith({
    bookId: "12",
    documentId: "42",
    images,
    revision: { instruction: "合計金額のマスクを解除する", outcome: { kind: "requested" } },
  });
  expect(repository.request).not.toHaveBeenCalled();
});

it.each(["", " \n "])("修正内容が空（%j）なら、保存済みの指示を消して最初から作り直す", async (instruction) => {
  expect(await usecase.execute({ ...input, instruction })).toEqual({ status: "valid", value: undefined });
  expect(repository.request).toHaveBeenCalledWith("12", "42", null, ["succeeded"], images);
  expect(repository.requestRevision).not.toHaveBeenCalled();
});

it("修正内容が空でも、見ていた画像と違えば作り直さず、読み直すよう返す", async () => {
  const result = await usecase.execute({ ...input, instruction: "", imageVersion: "old" });
  expect(result.status === "invalid" && result.errors[0].code).toBe(RF_ERROR_CODES.DOCUMENT_IMAGE_REPLACED);
  expect(repository.request).not.toHaveBeenCalled();
});

it.each([
  ["別の要求で作成中になっていたら、作成中だと返す", { requested: false as const, status: "running" as const }, RF_ERROR_CODES.INVALID_DOCUMENT, "公開領収書を作成中です"],
  ["別の要求で順番待ちになっていたら、作成中だと返す", { requested: false as const, status: "pending" as const }, RF_ERROR_CODES.INVALID_DOCUMENT, "公開領収書を作成中です"],
  ["別の作り直しが終わって画像が変わっていたら、読み直すよう返す", { requested: false as const, status: "succeeded" as const }, RF_ERROR_CODES.DOCUMENT_IMAGE_REPLACED, "別の画像に置き換わりました"],
  ["書類が消えていたら、見つからないと返す", null, RF_ERROR_CODES.DOCUMENT_NOT_FOUND, "書類が見つかりません"],
])("最初から作り直すのを受け付ける直前に、%s", async (_, outcome, code, message) => {
  repository.request.mockResolvedValue(outcome);
  const result = await usecase.execute({ ...input, instruction: "" });
  expect(result.status === "invalid" && result.errors[0]).toMatchObject({
    code,
    message: expect.stringContaining(message),
  });
});

it("位置が保存されていない公開領収書は、作り直しが要ることを返して受け付けない", async () => {
  repository.findRevisable.mockResolvedValue({ images, hasRegions: false });

  const result = await usecase.execute(input);

  expect(result.status === "invalid" && result.errors[0].code).toBe(RF_ERROR_CODES.MASKING_REGIONS_MISSING);
  expect(repository.requestRevision).not.toHaveBeenCalled();
});

it("書類が無ければ見つからないことを返す", async () => {
  repository.findRevisable.mockResolvedValue(null);

  const result = await usecase.execute(input);

  expect(result.status === "invalid" && result.errors[0].code).toBe(RF_ERROR_CODES.DOCUMENT_NOT_FOUND);
});

it("受け付ける直前に画像が変わっていたら、読み直すよう返す", async () => {
  repository.requestRevision.mockResolvedValue(false);

  const result = await usecase.execute(input);

  expect(result.status === "invalid" && result.errors[0].code).toBe(RF_ERROR_CODES.DOCUMENT_IMAGE_REPLACED);
});
