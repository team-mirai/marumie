import { ListDocumentMaskingsUsecase } from "@/server/contexts/research-fund/application/usecases/list-document-maskings-usecase";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

describe("公開領収書の状態の取得", () => {
  const repository = {
    listByBook: jest.fn(),
  } as unknown as jest.Mocked<DocumentMaskingRepository>;

  it("書類 ID をキーにして返す", async () => {
    const masking = {
      documentId: "42",
      status: "succeeded" as const,
      error: null,
      regionCount: 2,
      regions: null,
      hasMaskedVersion: true,
      instruction: null,
      imageVersion: "v1",
      confirmation: null,
      revision: null,
    };
    repository.listByBook.mockResolvedValue([masking]);

    expect(await new ListDocumentMaskingsUsecase(repository).execute("12")).toEqual({ "42": masking });
    expect(repository.listByBook).toHaveBeenCalledWith("12");
  });

});
