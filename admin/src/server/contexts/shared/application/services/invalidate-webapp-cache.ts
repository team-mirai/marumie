import "server-only";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";

export async function invalidateWebappCache(
  cacheInvalidator: ICacheInvalidator,
): Promise<string | null> {
  try {
    await cacheInvalidator.invalidateWebappCache();
    return null;
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "ウェブアプリのキャッシュを更新できませんでした";
  }
}
