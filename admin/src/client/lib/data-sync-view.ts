const DATA_SYNC_SCREEN = "/data-sync";

export const DATA_SYNC_DIRECTIONS = [
  { value: "export", label: "書き出し" },
  { value: "import", label: "取り込み" },
] as const;

export const DATA_SYNC_KINDS = [
  { value: "research-fund", label: "調査研究費" },
  { value: "political-fund", label: "政治資金" },
] as const;

export type DataSyncDirection = (typeof DATA_SYNC_DIRECTIONS)[number]["value"];
export type DataSyncKind = (typeof DATA_SYNC_KINDS)[number]["value"];

export interface DataSyncView {
  direction: DataSyncDirection;
  kind: DataSyncKind;
}

type SearchParamValue = string | string[] | undefined;

function pick<T extends string>(options: readonly { value: T }[], value: SearchParamValue): T {
  return options.find((option) => option.value === value)?.value ?? options[0].value;
}

export function parseDataSyncView(params: {
  direction?: SearchParamValue;
  kind?: SearchParamValue;
}): DataSyncView {
  return {
    direction: pick(DATA_SYNC_DIRECTIONS, params.direction),
    kind: pick(DATA_SYNC_KINDS, params.kind),
  };
}

export function dataSyncHref({ direction, kind }: DataSyncView): string {
  return `${DATA_SYNC_SCREEN}?${new URLSearchParams({ direction, kind }).toString()}`;
}
