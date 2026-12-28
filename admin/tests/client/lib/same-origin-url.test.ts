/**
 * @jest-environment jsdom
 */
import { sameOriginUrl } from "@/client/lib/same-origin-url";

it("同じサイトの中の移り先は、検索条件も含めて URL にする", () => {
  expect(sameOriginUrl("/political-organizations/2/report-profile?year=2026")).toBe(
    `${window.location.origin}/political-organizations/2/report-profile?year=2026`,
  );
});

it.each([
  "//evil.example/transactions",
  "https://evil.example/",
  "javascript:alert(1)",
  "http://[",
  undefined,
  null,
  1,
])("別のサイトや壊れた移り先（%s）は使わない", (destination) => {
  expect(sameOriginUrl(destination)).toBeNull();
});
