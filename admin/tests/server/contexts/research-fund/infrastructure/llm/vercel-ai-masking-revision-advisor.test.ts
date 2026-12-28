import { anthropic } from "@ai-sdk/anthropic";
import { MockLanguageModelV3 } from "ai/test";
import { VercelAIMaskingRevisionAdvisor } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-masking-revision-advisor";

jest.mock("@ai-sdk/anthropic", () => ({ anthropic: jest.fn() }));

function mockOutput(output: unknown) {
  const model = new MockLanguageModelV3({
    doGenerate: {
      content: [{ type: "text", text: JSON.stringify(output) }],
      finishReason: { unified: "stop", raw: "end_turn" },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    },
  });
  jest.mocked(anthropic).mockReturnValue(model);
  return model;
}

describe("VercelAIMaskingRevisionAdvisor（LLM のみモック、SDK の構造化出力は実行）", () => {
  const advisor = new VercelAIMaskingRevisionAdvisor();

  it("修正内容を渡して依頼の一覧を受け取り、前後の空白を落とす", async () => {
    const model = mockOutput({ requests: ["合計金額のマスクを解除する ", "電話番号をマスクする"] });

    const requests = await advisor.splitRequests("合計金額のマスクを解除し、電話番号をマスクする");

    expect(requests).toEqual(["合計金額のマスクを解除する", "電話番号をマスクする"]);
    expect(JSON.stringify(model.doGenerateCalls[0].prompt[1])).toContain(
      "合計金額のマスクを解除し、電話番号をマスクする",
    );
  });

  it("空の依頼が混ざっていれば、依頼が欠けているかもしれないので、1 件も読み取れなかったことにする", async () => {
    mockOutput({ requests: ["合計金額のマスクを解除する", " "] });

    expect(await advisor.splitRequests("合計金額のマスクを解除し、電話番号をマスクする")).toEqual([]);
  });

  it("依頼に 1 始まりの番号を付けて渡し、回答の番号を 0 始まりの添字に直して返す", async () => {
    const model = mockOutput({
      requests: [
        { request: 1, status: "resolved" },
        { request: 2, status: "resolved" },
      ],
      unmask: [{ request: 1, id: 3, item: "合計金額" }],
      mask: [{ request: 2, line: 1, text: "090-1234-5678", occurrence: 1, label: "電話番号", item: "電話番号" }],
    });

    const answer = await advisor.advise({
      original: new Uint8Array([0xff, 0xd8, 1]),
      masked: new Uint8Array([0xff, 0xd8, 2]),
      width: 800,
      height: 1200,
      pageNumber: 1,
      pageCount: 1,
      lines: ["TEL 090-1234-5678"],
      regions: [],
      instruction: "合計金額のマスクを解除し、電話番号をマスクする",
      requests: ["合計金額のマスクを解除する", "電話番号をマスクする"],
    });

    expect(answer).toEqual({
      requests: [
        { requestIndex: 0, status: "resolved" },
        { requestIndex: 1, status: "resolved" },
      ],
      unmask: [{ requestIndex: 0, id: 3, item: "合計金額" }],
      mask: [
        { requestIndex: 1, lineIndex: 0, text: "090-1234-5678", occurrence: 1, label: "電話番号", item: "電話番号" },
      ],
    });
    const prompt = JSON.stringify(model.doGenerateCalls[0].prompt[1]);
    expect(prompt).toContain("[1] 合計金額のマスクを解除する");
    expect(prompt).toContain("[2] 電話番号をマスクする");
  });
});
