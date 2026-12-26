import { config } from "@/proxy";

// why: Next.js は matcher の文字列を、パス全体に一致する正規表現に変換する
const toRegExp = (matcher: string) => new RegExp(`^${matcher}$`);

describe("proxy matcher", () => {
  const matchers = config.matcher.map(toRegExp);
  const runsProxy = (pathname: string) => matchers.some((re) => re.test(pathname));

  describe("認証ゲートを通す（proxy が実行される）", () => {
    const guardedPaths = [
      "/",
      "/political-organizations",
      "/political-organizations/1",
      "/counterparts/5",
      "/export-report/1/2026",
      "/upload-csv",
      "/users",
    ];

    it.each(guardedPaths)("%s", (pathname) => {
      expect(runsProxy(pathname)).toBe(true);
    });
  });

  describe("拡張子を付けた動的ルートも認証ゲートを通す（F1 リグレッション）", () => {
    const bypassAttempts = [
      "/political-organizations/1.png",
      "/political-organizations/1.jpg",
      "/political-organizations/1.jpeg",
      "/political-organizations/1.svg",
      "/political-organizations/1.gif",
      "/political-organizations/1.webp",
      "/counterparts/5.png",
      "/export-report/1/2026.png",
      "/users.svg",
    ];

    it.each(bypassAttempts)("%s", (pathname) => {
      expect(runsProxy(pathname)).toBe(true);
    });
  });

  describe("静的アセットのプレフィックスのみ除外される", () => {
    const excludedPaths = [
      "/_next/static/chunks/main.js",
      "/_next/image",
      "/favicon.ico",
    ];

    it.each(excludedPaths)("%s", (pathname) => {
      expect(runsProxy(pathname)).toBe(false);
    });
  });
});
