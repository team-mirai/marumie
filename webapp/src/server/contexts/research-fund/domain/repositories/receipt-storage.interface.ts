export interface ReceiptStorage {
  createSignedUrl(storageKey: string, expiresIn: number): Promise<string>;
}
