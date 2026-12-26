import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

// why: Anthropic API のリクエストの上限は 32MB で、base64 にすると約 1.33 倍になるので、プロンプトの分を残して収まる大きさにする（#1824）
export const DOCUMENT_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;

export const DOCUMENT_UPLOAD_MAX_SIZE_LABEL = "20MB";

const UPLOAD_KEY_ROOT = "uploads";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface DocumentUploadOwner {
  politicianId: string;
  userId: string;
}

export interface DocumentUpload {
  uploadKey: string;
  originalFilename: string;
}

export function documentUploadSizeError(size: number, filename?: string): string | null {
  if (!Number.isFinite(size) || size <= 0)
    return `空のファイルはアップロードできません${filename ? `（${filename}）` : ""}`;
  if (size > DOCUMENT_UPLOAD_MAX_BYTES)
    return `1ファイル${DOCUMENT_UPLOAD_MAX_SIZE_LABEL}までです${filename ? `（${filename}）` : ""}`;
  return null;
}

export const DocumentUploadKey = {
  prefix(owner: DocumentUploadOwner): string {
    return `${UPLOAD_KEY_ROOT}/${owner.politicianId}/${owner.userId}/`;
  },
  belongsTo(uploadKey: string, owner: DocumentUploadOwner): boolean {
    const prefix = DocumentUploadKey.prefix(owner);
    return uploadKey.startsWith(prefix) && UUID_PATTERN.test(uploadKey.slice(prefix.length));
  },
};

// why: ブラウザが申告する MIME は実際の中身と違うことがあるので、先頭のバイト列で判定する
export function validateUploadedDocument(bytes: Uint8Array): ResearchFundResult<string> {
  const sizeError = documentUploadSizeError(bytes.length);
  if (sizeError)
    return invalidResearchFundResult("document", RF_ERROR_CODES.INVALID_DOCUMENT, sizeError);
  const mime = DocumentFormat.detect(bytes);
  if (!mime)
    return invalidResearchFundResult(
      "document",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      "JPEG・PNG・PDFの書類を指定してください（ファイルの中身が対応する形式ではありません）",
    );
  return { status: "valid", value: mime };
}
