import { RenderDocumentPageUsecase } from "@/server/contexts/research-fund/application/usecases/render-document-page-usecase";
import { DocumentImageVersion } from "@/server/contexts/research-fund/domain/models/document-image-version";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";
import type { DocumentRasterCodec } from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import type { DocumentStorage } from "@/server/contexts/research-fund/domain/repositories/document-storage.interface";

const images = { storageKey: "original", mime: "image/png", maskedKey: "masked" as string | null, status: "succeeded" as const };
const repository = { findImages: jest.fn() } as unknown as jest.Mocked<DocumentMaskingRepository>;
const storage = { download: jest.fn() } as unknown as jest.Mocked<DocumentStorage>;
const document = { pageCount: 2, renderPage: jest.fn(), readEmbeddedText: jest.fn(), close: jest.fn() };
const codec = { open: jest.fn(), toJpeg: jest.fn() } as unknown as jest.Mocked<DocumentRasterCodec>;
const usecase = new RenderDocumentPageUsecase(repository, storage, codec);
const bytes = new Uint8Array([1]);
const jpeg = new Uint8Array([2]);
const input = {
  bookId: "12",
  documentId: "42",
  version: "original" as "original" | "masked",
  imageVersion: DocumentImageVersion.of(images),
  page: 2,
  thumbnail: false,
};

beforeEach(() => {
  jest.resetAllMocks();
  repository.findImages.mockResolvedValue(images);
  storage.download.mockResolvedValue({ status: "valid", value: bytes });
  codec.open.mockResolvedValue(document);
  codec.toJpeg.mockReturnValue(jpeg);
});

it.each([
  ["original" as const, "original", "image/png"],
  ["masked" as const, "masked", "application/pdf"],
])("%s のページを画像にし、ページ数を添えて返す", async (version, key, mime) => {
  expect(await usecase.execute({ ...input, version })).toEqual({
    status: "valid",
    value: { jpeg, pageCount: 2 },
  });
  expect(storage.download).toHaveBeenCalledWith(key);
  expect(codec.open).toHaveBeenCalledWith({ bytes, mime });
  expect(document.renderPage).toHaveBeenCalledWith(1, 2000);
  expect(document.close).toHaveBeenCalledTimes(1);
});

it("見ていた画像から置き換わっていたら、新しい画像を返さず読み直すよう伝える", async () => {
  repository.findImages.mockResolvedValue({ ...images, maskedKey: "remade" });

  const result = await usecase.execute(input);

  expect(result.status === "invalid" && result.errors[0].code).toBe("RF_DOCUMENT_IMAGE_REPLACED");
  expect(storage.download).not.toHaveBeenCalled();
});

it.each([0, 3, 1.5, Number.NaN])("無いページ（%p）は描画せずに書類を閉じる", async (page) => {
  const result = await usecase.execute({ ...input, page });

  expect(result.status === "invalid" && result.errors[0].code).toBe("RF_DOCUMENT_PAGE_NOT_FOUND");
  expect(document.renderPage).not.toHaveBeenCalled();
  expect(document.close).toHaveBeenCalledTimes(1);
});

it("公開領収書がまだ無ければ返さない", async () => {
  const current = { ...images, maskedKey: null };
  repository.findImages.mockResolvedValue(current);

  const result = await usecase.execute({
    ...input,
    version: "masked",
    imageVersion: DocumentImageVersion.of(current),
  });

  expect(result.status === "invalid" && result.errors[0].message).toBe("公開領収書はまだありません");
});

it.each([
  [false, 2000],
  [true, 320],
])("縮小画像の指定（%p）に応じた大きさ（長辺 %i）で最初から描く", async (thumbnail, maxEdge) => {
  const page = { width: 1, height: 1, rgba: new Uint8Array(4) };
  document.renderPage.mockResolvedValue(page);

  await usecase.execute({ ...input, version: "masked", thumbnail });

  expect(document.renderPage).toHaveBeenCalledWith(1, maxEdge);
  expect(codec.toJpeg).toHaveBeenCalledWith(page);
});
