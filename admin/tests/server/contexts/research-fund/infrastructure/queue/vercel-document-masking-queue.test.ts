import { handleCallback, send } from "@vercel/queue";
import {
  buildDocumentMaskingQueue,
  createDocumentMaskingCallback,
} from "@/server/contexts/research-fund/infrastructure/queue/vercel-document-masking-queue";

jest.mock("@vercel/queue", () => ({ handleCallback: jest.fn(), send: jest.fn() }));

const originalDeploymentId = process.env.VERCEL_DEPLOYMENT_ID;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.VERCEL_DEPLOYMENT_ID = "dpl_test";
});
afterEach(() => {
  jest.restoreAllMocks();
  if (originalDeploymentId === undefined) delete process.env.VERCEL_DEPLOYMENT_ID;
  else process.env.VERCEL_DEPLOYMENT_ID = originalDeploymentId;
});

describe("buildDocumentMaskingQueue", () => {
  it("Vercel 上のデプロイでは、公開用の版の作成をキューに依頼する", async () => {
    const queue = buildDocumentMaskingQueue();

    await queue.notify();

    expect(queue.enabled).toBe(true);
    expect(send).toHaveBeenCalledWith("research-fund-document-masking", { kind: "process-pending" });
  });

  it("キューに積めなくても依頼元を失敗させない（書類は未作成のまま残り、定期実行が拾い直す）", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(send).mockRejectedValue(new Error("queue unavailable"));

    await expect(buildDocumentMaskingQueue().notify()).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalled();
  });

  it("Vercel 以外の環境（ローカル・CI・E2E）では何も依頼しない", async () => {
    delete process.env.VERCEL_DEPLOYMENT_ID;
    const queue = buildDocumentMaskingQueue();

    await queue.notify();

    expect(queue.enabled).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("createDocumentMaskingCallback", () => {
  it("メッセージの中身を使わずに、届くたびに処理を 1 回呼ぶ", async () => {
    const run = jest.fn(async () => {});
    createDocumentMaskingCallback(run);
    const [handler] = jest.mocked(handleCallback).mock.calls[0];

    await handler({ kind: "unknown" }, {} as Parameters<typeof handler>[1]);

    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith();
  });

  it("失敗したら間を空けて試し直し、3 回目の配送でも失敗したらメッセージを捨てる", () => {
    createDocumentMaskingCallback(async () => {});
    const retry = jest.mocked(handleCallback).mock.calls[0][1]?.retry;
    const metadata = (deliveryCount: number) =>
      ({ deliveryCount }) as Parameters<NonNullable<typeof retry>>[1];

    expect(retry?.(new Error("db"), metadata(2))).toEqual({ afterSeconds: 60 });
    expect(retry?.(new Error("db"), metadata(3))).toEqual({ acknowledge: true });
  });
});
