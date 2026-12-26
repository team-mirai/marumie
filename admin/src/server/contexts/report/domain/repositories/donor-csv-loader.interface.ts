import type { DonorCsvRecord } from "@/server/contexts/report/domain/models/donor-csv-record";

export interface IDonorCsvLoader {
  load(csvContent: string): DonorCsvRecord[];
}
