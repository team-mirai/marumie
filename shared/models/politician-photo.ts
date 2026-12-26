// why: Vercel の関数が受け取れるリクエスト本体は 4.5MB まで
export const POLITICIAN_PHOTO_MAX_BYTES = 3 * 1024 * 1024;

// why: シェア用画像を描く satori は WebP を読めない（#2042）
export const POLITICIAN_PHOTO_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
} as const;
export type PoliticianPhotoMime = keyof typeof POLITICIAN_PHOTO_TYPES;

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function detectMime(bytes: Uint8Array): PoliticianPhotoMime | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  return null;
}

export type PoliticianPhotoValidation =
  | { status: "valid"; mime: PoliticianPhotoMime }
  | { status: "invalid"; message: string };

export const PoliticianPhoto = {
  validate(bytes: Uint8Array): PoliticianPhotoValidation {
    if (!bytes.length) return { status: "invalid", message: "画像ファイルを選択してください" };
    if (bytes.length > POLITICIAN_PHOTO_MAX_BYTES)
      return { status: "invalid", message: "顔写真は3MB以下の画像にしてください" };
    const mime = detectMime(bytes);
    if (!mime) return { status: "invalid", message: "顔写真は JPEG・PNG の画像にしてください" };
    return { status: "valid", mime };
  },
  buildPath(politicianId: string, mime: PoliticianPhotoMime, uniqueId: string) {
    return `politicians/${politicianId}/${uniqueId}.${POLITICIAN_PHOTO_TYPES[mime]}`;
  },
  buildPoliticalOrganizationPath(
    organizationId: string,
    mime: PoliticianPhotoMime,
    uniqueId: string,
  ) {
    return `political-organizations/${organizationId}/${uniqueId}.${POLITICIAN_PHOTO_TYPES[mime]}`;
  },
};
