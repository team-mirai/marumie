import type { PreviewDonorCsvRowStatus } from "@/server/contexts/report/domain/models/preview-donor-csv-row";

interface DonorCsvStatusBadge {
  label: string;
  className: string;
}

const DONOR_CSV_STATUS_BADGES: Record<PreviewDonorCsvRowStatus, DonorCsvStatusBadge> = {
  valid: {
    label: "正常",
    className: "border-primary-active text-primary-active bg-accent",
  },
  transaction_not_found: {
    label: "取引なし",
    className: "border-subtle-foreground text-muted-foreground bg-secondary",
  },
  invalid: {
    label: "エラー",
    className: "border-destructive text-destructive bg-card",
  },
  type_mismatch: {
    label: "種別不整合",
    className: "border-destructive text-destructive bg-card",
  },
};

export function resolveDonorCsvStatusBadge(status: PreviewDonorCsvRowStatus): DonorCsvStatusBadge {
  return DONOR_CSV_STATUS_BADGES[status];
}
