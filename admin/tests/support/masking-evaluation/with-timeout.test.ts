import { withTimeout } from "./with-timeout";

describe("withTimeout", () => {
  it("期限内に終われば、その結果を返す", async () => {
    await expect(withTimeout(Promise.resolve("済み"), 1000)).resolves.toBe("済み");
  });

  it("期限内に失敗すれば、その失敗を伝える", async () => {
    await expect(withTimeout(Promise.reject(new Error("API の失敗")), 1000)).rejects.toThrow(
      "API の失敗",
    );
  });

  it("期限を過ぎても終わらなければ、期限切れのエラーにする", async () => {
    await expect(withTimeout(new Promise(() => {}), 10)).rejects.toThrow(
      "0.01 秒以内に終わりませんでした",
    );
  });
});
