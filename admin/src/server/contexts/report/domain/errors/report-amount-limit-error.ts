import type { ValidationError } from "@/server/contexts/report/domain/types/validation";

export class ReportAmountLimitError extends Error {
  constructor(errors: ValidationError[]) {
    super(errors.map((e) => e.message).join("\n"));
    this.name = "ReportAmountLimitError";
  }
}
