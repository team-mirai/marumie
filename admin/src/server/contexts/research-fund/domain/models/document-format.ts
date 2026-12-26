import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

const DOCUMENT_FORMATS = {
  "image/jpeg": { extension: "jpg", signature: [0xff, 0xd8, 0xff] },
  "image/png": { extension: "png", signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  "application/pdf": { extension: "pdf", signature: [0x25, 0x50, 0x44, 0x46, 0x2d] },
} as const satisfies Record<string, { extension: string; signature: readonly number[] }>;

export type DocumentMime = keyof typeof DOCUMENT_FORMATS;

export const DOCUMENT_MIME_TYPES = Object.keys(DOCUMENT_FORMATS) as DocumentMime[];

const UNSUPPORTED_MESSAGES = {
  upload: "JPG・PNG・PDFのみアップロードできます",
  extraction: "JPG・PNG・PDFのみ読み取れます",
  masking: "JPG・PNG・PDFのみ公開用の版を作れます",
} as const;

type DocumentOperation = keyof typeof UNSUPPORTED_MESSAGES;

export const DocumentFormat = {
  isSupported(mime: string): mime is DocumentMime {
    return (DOCUMENT_MIME_TYPES as readonly string[]).includes(mime);
  },
  extension(mime: string): string | null {
    return DocumentFormat.isSupported(mime) ? DOCUMENT_FORMATS[mime].extension : null;
  },
  detect(bytes: Uint8Array): DocumentMime | null {
    return (
      DOCUMENT_MIME_TYPES.find((mime) => {
        const { signature } = DOCUMENT_FORMATS[mime];
        return (
          bytes.length >= signature.length &&
          signature.every((byte, index) => bytes[index] === byte)
        );
      }) ?? null
    );
  },
  unsupportedReason(mime: string, operation: DocumentOperation): string | null {
    return DocumentFormat.isSupported(mime) ? null : UNSUPPORTED_MESSAGES[operation];
  },
  validate(mime: string, operation: DocumentOperation): ResearchFundResult<DocumentMime> {
    if (DocumentFormat.isSupported(mime)) return { status: "valid", value: mime };
    return invalidResearchFundResult(
      "document",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      UNSUPPORTED_MESSAGES[operation],
    );
  },
};
