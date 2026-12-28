import { RequestAllDocumentMaskingsUsecase } from "@/server/contexts/research-fund/application/usecases/request-all-document-maskings-usecase";
import { GetDocumentMaskingRegenerationProgressUsecase } from "@/server/contexts/research-fund/application/usecases/get-document-masking-regeneration-progress-usecase";
import { MASKING_MAX_RUNNING } from "@/server/contexts/research-fund/domain/models/document-masking";
import type { DocumentMaskingRepository } from "@/server/contexts/research-fund/domain/repositories/document-masking-repository.interface";

const repository = {
  requestAll: jest.fn(),
  countUnfinished: jest.fn(),
  countByStatus: jest.fn(),
  countConfirmed: jest.fn(),
} as unknown as jest.Mocked<DocumentMaskingRepository>;

beforeEach(() => jest.resetAllMocks());

describe("RequestAllDocumentMaskingsUsecase", () => {
  it("作成済みと失敗の書類だけを、すべての帳簿から作り直しの対象に戻す（作成中は二重に作らないため戻さない）", async () => {
    repository.requestAll.mockResolvedValue(0);
    const queue = { enabled: true, notify: jest.fn() };

    await new RequestAllDocumentMaskingsUsecase(repository, queue).execute();

    expect(repository.requestAll).toHaveBeenCalledWith(["succeeded", "failed"]);
  });

  it("戻した分を、空いている枠の数だけキューに依頼する（あとは作成中の処理が次を依頼する）", async () => {
    repository.requestAll.mockResolvedValue(300);
    repository.countUnfinished.mockResolvedValue({ pending: 300, running: 1 });
    const queue = { enabled: true, notify: jest.fn() };

    expect(await new RequestAllDocumentMaskingsUsecase(repository, queue).execute()).toEqual({
      requested: 300,
      notified: MASKING_MAX_RUNNING - 1,
    });
    expect(queue.notify).toHaveBeenCalledTimes(MASKING_MAX_RUNNING - 1);
  });

  it("戻した書類が無ければキューに依頼しない", async () => {
    repository.requestAll.mockResolvedValue(0);
    const queue = { enabled: true, notify: jest.fn() };

    expect(await new RequestAllDocumentMaskingsUsecase(repository, queue).execute()).toEqual({
      requested: 0,
      notified: 0,
    });
    expect(queue.notify).not.toHaveBeenCalled();
  });

  it("戻した後に件数を数えられなくても受付は失敗にせず、戻した数を返す（定期実行が拾い直す）", async () => {
    repository.requestAll.mockResolvedValue(300);
    repository.countUnfinished.mockRejectedValue(new Error("connection lost"));
    const queue = { enabled: true, notify: jest.fn() };
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});

    expect(await new RequestAllDocumentMaskingsUsecase(repository, queue).execute()).toEqual({
      requested: 300,
      notified: 0,
    });
    expect(queue.notify).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("キューを使えない環境では戻すだけにする（定期実行の呼び出しで作る）", async () => {
    repository.requestAll.mockResolvedValue(5);
    const queue = { enabled: false, notify: jest.fn() };

    expect(await new RequestAllDocumentMaskingsUsecase(repository, queue).execute()).toEqual({
      requested: 5,
      notified: 0,
    });
    expect(queue.notify).not.toHaveBeenCalled();
  });
});

describe("GetDocumentMaskingRegenerationProgressUsecase", () => {
  it("すべての帳簿の状態ごとの件数から、対象・残り・失敗の件数を返す", async () => {
    repository.countByStatus.mockResolvedValue({ pending: 3, running: 1, succeeded: 10, failed: 2 });
    repository.countConfirmed.mockResolvedValue(6);

    expect(await new GetDocumentMaskingRegenerationProgressUsecase(repository).execute()).toEqual({
      targetCount: 12,
      remainingCount: 4,
      failedCount: 2,
      confirmedCount: 6,
    });
    expect(repository.countConfirmed).toHaveBeenCalledWith(["succeeded", "failed"]);
  });
});
