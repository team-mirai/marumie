import type { PreviewDonorCsvRow } from "@/server/contexts/report/domain/models/preview-donor-csv-row";

export interface PreviewDonorCsvSummary {
  total: number;
  valid: number;
  validNew: number;
  validExisting: number;
  invalid: number;
  transactionNotFound: number;
  typeMismatch: number;
}

export function calculateDonorPreviewSummary(rows: PreviewDonorCsvRow[]): PreviewDonorCsvSummary {
  const summary = {
    total: rows.length,
    valid: 0,
    validNew: 0,
    validExisting: 0,
    invalid: 0,
    transactionNotFound: 0,
    typeMismatch: 0,
  };

  for (const row of rows) {
    switch (row.status) {
      case "valid":
        summary.valid++;
        if (row.matchingDonor) {
          summary.validExisting++;
        } else {
          summary.validNew++;
        }
        break;
      case "invalid":
        summary.invalid++;
        break;
      case "transaction_not_found":
        summary.transactionNotFound++;
        break;
      case "type_mismatch":
        summary.typeMismatch++;
        break;
    }
  }

  return summary;
}
