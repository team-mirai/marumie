import { anthropic } from "@ai-sdk/anthropic";
import { MockLanguageModelV3 } from "ai/test";
import {
  buildPersonalInfoTextSelectionPrompt,
  formatReadLines,
} from "@/server/contexts/research-fund/domain/services/personal-info-masking-prompt";
import { VercelAIPersonalInfoTextSelector } from "@/server/contexts/research-fund/infrastructure/llm/vercel-ai-personal-info-text-selector";

jest.mock("@ai-sdk/anthropic", () => ({ anthropic: jest.fn() }));

const page = {
  jpeg: new Uint8Array([0xff, 0xd8, 1]),
  lines: ["電話番号", "090-1234-5678", "取扱番号 7788123"],
  instruction: null,
};
const selector = new VercelAIPersonalInfoTextSelector();

function mockOutput(text: string) {
  const model = new MockLanguageModelV3({
    doGenerate: {
      content: [{ type: "text", text }],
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

describe("VercelAIPersonalInfoTextSelector（LLM のみモック、SDK の構造化出力は実行）", () => {
  const originalModel = process.env.RESEARCH_FUND_MASKING_MODEL;
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.RESEARCH_FUND_MASKING_MODEL;
  });
  afterAll(() => {
    if (originalModel === undefined) delete process.env.RESEARCH_FUND_MASKING_MODEL;
    else process.env.RESEARCH_FUND_MASKING_MODEL = originalModel;
  });

  it("プロンプトと、画像・番号付きの読み取った行を渡し、1 始まりの行番号を 0 始まりの添字に直して返す", async () => {
    const model = mockOutput(
      JSON.stringify({ targets: [{ line: 2, text: "090-1234-5678", label: "議員の電話番号" }] }),
    );

    const targets = await selector.select(page);

    // 塗る理由（「議員の電話番号」）は、表示する種類の名前に直す
    expect(targets).toEqual([{ lineIndex: 1, text: "090-1234-5678", label: "電話番号" }]);
    expect(anthropic).toHaveBeenCalledWith("claude-opus-5-5");
    const [call] = model.doGenerateCalls;
    expect(call.prompt[0]).toEqual({ role: "system", content: buildPersonalInfoTextSelectionPrompt(null) });
    expect(call.prompt[1]).toMatchObject({
      role: "user",
      content: [
        { type: "file", mediaType: "image/jpeg" },
        { type: "text", text: formatReadLines(page.lines) },
      ],
    });
  });

  it("行を示さない答えと、示した行の範囲外の番号は、読み取った行に無いもの（null）として返す", async () => {
    mockOutput(
      JSON.stringify({
        targets: [
          { line: null, text: "1234", label: "カード番号" },
          { line: 4, text: "5678", label: "会員番号" },
          { line: 0, text: "9999", label: "会員番号" },
        ],
      }),
    );

    expect((await selector.select(page)).map((target) => target.lineIndex)).toEqual([null, null, null]);
  });

  it("書類ごとの追加の指示をプロンプトに添え、RESEARCH_FUND_MASKING_MODEL でモデルを差し替えられる", async () => {
    process.env.RESEARCH_FUND_MASKING_MODEL = "claude-sonnet-5";
    const model = mockOutput(JSON.stringify({ targets: [] }));

    expect(await selector.select({ ...page, instruction: "注文者の氏名も黒塗りにして" })).toEqual([]);
    expect(anthropic).toHaveBeenCalledWith("claude-sonnet-5");
    expect(model.doGenerateCalls[0].prompt[0]).toEqual({
      role: "system",
      content: buildPersonalInfoTextSelectionPrompt("注文者の氏名も黒塗りにして"),
    });
  });

  it("構造化出力にならない応答は失敗にする（塗る箇所が分からないまま進めない）", async () => {
    mockOutput("個人情報は見当たりません");

    await expect(selector.select(page)).rejects.toThrow();
  });
});
