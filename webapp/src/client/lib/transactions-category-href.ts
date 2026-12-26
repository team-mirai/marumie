export function transactionsCategoryHref(
  pathname: string,
  searchParams: URLSearchParams,
  categoryKey: string,
): string {
  const params = new URLSearchParams(searchParams.toString());
  params.set("categories", categoryKey);
  params.delete("page");
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
