import { config } from "@/proxy";

// why: Next.js は matcher の文字列を、パス全体に一致する正規表現に変換する
const toRegExp = (matcher: string) => new RegExp(`^${matcher}$`);

describe("proxy matcher", () => {
  const matchers = config.matcher.map(toRegExp);
  const runsProxy = (pathname: string) => matchers.some((re) => re.test(pathname));

  describe("ゲートを通す（proxy が実行される）", () => {
    const guardedPaths = ["/", "/o/team-mirai", "/o/team-mirai/2026"];

    it.each(guardedPaths)("%s", (pathname) => {
      expect(runsProxy(pathname)).toBe(true);
    });
  });

  describe("拡張子を付けた動的ルートもゲートを通す（F3 リグレッション）", () => {
    const bypassAttempts = [
      "/o/team-mirai/2026.png",
      "/o/team-mirai/2026.jpg",
      "/o/team-mirai/2026.jpeg",
      "/o/team-mirai/2026.svg",
      "/o/team-mirai/2026.gif",
      "/o/team-mirai/2026.webp",
      "/o/team-mirai.png",
    ];

    it.each(bypassAttempts)("%s", (pathname) => {
      expect(runsProxy(pathname)).toBe(true);
    });
  });

  describe("静的アセットのプレフィックスのみ除外される", () => {
    const excludedPaths = ["/_next/static/chunks/main.js", "/_next/image", "/favicon.ico"];

    it.each(excludedPaths)("%s", (pathname) => {
      expect(runsProxy(pathname)).toBe(false);
    });
  });
});
