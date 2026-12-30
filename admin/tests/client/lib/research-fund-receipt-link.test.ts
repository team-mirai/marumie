/**
 * @jest-environment jsdom
 */
import {
  parseReceiptLink,
  receiptLinkUrl,
  showReceiptLinkInAddressBar,
} from "@/client/lib/research-fund-receipt-link";

test.each([
  ["3", 3],
  [undefined, 1],
  ["", 1],
  ["0", 1],
  ["-1", 1],
  ["1.5", 1],
  ["abc", 1],
  ["99999999999999999999", 1],
  [["2", "5"], 2],
])("ページの指定 %p は %p ページ目として読む", (page, expected) => {
  expect(parseReceiptLink("42", page)).toEqual({ documentId: "42", page: expected });
});

test("領収書の指定が無ければリンクとみなさない", () => {
  expect(parseReceiptLink(undefined, "2")).toBeNull();
});

test("絞り込みの指定を残して、領収書とページだけを付け外しする", () => {
  const list = "https://example.com/entries?status=draft";
  const linked = receiptLinkUrl(list, { documentId: "42", page: 2 });
  expect(linked).toBe("https://example.com/entries?status=draft&receipt=42&page=2");
  expect(receiptLinkUrl(linked, { documentId: "43", page: 1 })).toBe(
    "https://example.com/entries?status=draft&receipt=43&page=1",
  );
  expect(receiptLinkUrl(linked, null)).toBe(list);
});

test("アドレスバーの URL は、履歴を増やさずに書き換わる", () => {
  window.history.replaceState(null, "", "/entries?status=draft");
  const { length } = window.history;
  showReceiptLinkInAddressBar({ documentId: "42", page: 2 });
  expect(window.location.search).toBe("?status=draft&receipt=42&page=2");
  showReceiptLinkInAddressBar(null);
  expect(window.location.search).toBe("?status=draft");
  expect(window.history.length).toBe(length);
});
