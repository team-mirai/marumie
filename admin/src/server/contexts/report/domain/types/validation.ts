export interface ValidationError {
  path: string;
  code: string;
  message: string;
  severity: "error" | "warning";
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

export const ValidationErrorCode = {
  REQUIRED: "REQUIRED",
  INVALID_FORMAT: "INVALID_FORMAT",
  MAX_LENGTH_EXCEEDED: "MAX_LENGTH_EXCEEDED",
  MAX_COUNT_EXCEEDED: "MAX_COUNT_EXCEEDED",
  INVALID_VALUE: "INVALID_VALUE",
  NEGATIVE_VALUE: "NEGATIVE_VALUE",
  CONSISTENCY_ERROR: "CONSISTENCY_ERROR",
} as const;
