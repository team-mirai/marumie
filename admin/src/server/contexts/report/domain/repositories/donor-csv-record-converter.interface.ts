import type { DonorCsvRecord } from "@/server/contexts/report/domain/models/donor-csv-record";
import type { PreviewDonorCsvRow } from "@/server/contexts/report/domain/models/preview-donor-csv-row";

export interface IDonorCsvRecordConverter {
  convert(record: DonorCsvRecord): PreviewDonorCsvRow;
}
