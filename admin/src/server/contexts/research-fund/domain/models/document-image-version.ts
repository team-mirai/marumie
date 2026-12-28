import "server-only";
import { createHash } from "node:crypto";

export interface DocumentImageVersion {
  storageKey: string;
  maskedKey: string | null;
}

export const DocumentImageVersion = {
  of({ storageKey, maskedKey }: DocumentImageVersion): string {
    return createHash("sha256")
      .update(JSON.stringify([storageKey, maskedKey]), "utf8")
      .digest("hex")
      .slice(0, 32);
  },
};
