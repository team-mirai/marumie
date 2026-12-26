import "server-only";

export class CsvFormatError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "CsvFormatError";
  }
}

export class ProcessingError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "ProcessingError";
  }
}

export class NoValidRowsError extends Error {
  constructor(message = "インポート可能な行がありません") {
    super(message);
    this.name = "NoValidRowsError";
  }
}
