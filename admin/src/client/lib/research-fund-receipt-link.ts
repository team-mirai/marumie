export interface ReceiptLink {
  documentId: string;
  page: number;
}

type LinkParam = string | readonly string[] | undefined;

const RECEIPT_PARAM = "receipt";
const PAGE_PARAM = "page";

export function parseReceiptLink(receipt: LinkParam, page: LinkParam): ReceiptLink | null {
  const documentId = firstOf(receipt);
  if (documentId === undefined) return null;
  const number = firstOf(page) ?? "";
  return { documentId, page: /^[1-9]\d{0,4}$/.test(number) ? Number(number) : 1 };
}

export function receiptLinkUrl(href: string, link: ReceiptLink | null): string {
  const url = new URL(href);
  url.searchParams.delete(RECEIPT_PARAM);
  url.searchParams.delete(PAGE_PARAM);
  if (link !== null) {
    url.searchParams.set(RECEIPT_PARAM, link.documentId);
    url.searchParams.set(PAGE_PARAM, String(link.page));
  }
  return url.toString();
}

export function showReceiptLinkInAddressBar(link: ReceiptLink | null): void {
  const params = new URL(window.location.href).searchParams;
  const current = parseReceiptLink(
    params.get(RECEIPT_PARAM) ?? undefined,
    params.get(PAGE_PARAM) ?? undefined,
  );
  if (current?.documentId === link?.documentId && current?.page === link?.page) return;
  window.history.replaceState(null, "", receiptLinkUrl(window.location.href, link));
}

function firstOf(param: LinkParam): string | undefined {
  return typeof param === "string" ? param : param?.[0];
}
