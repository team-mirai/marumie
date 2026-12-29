import { SyncImportForbiddenError } from "@/server/contexts/shared/domain/models/sync-import-file";
import {
  assertSyncImportAllowed,
  syncImportUnavailableReason,
} from "@/server/contexts/shared/domain/services/sync-import-availability";

describe("syncImportUnavailableReason", () => {
  it("本番ではフラグがあっても、本番だから使えないことと使える環境を返す", () => {
    expect(
      syncImportUnavailableReason({ dataSyncImportEnabled: "true", vercelEnv: "production" }),
    ).toBe("本番環境では取り込めません。取り込みは開発・ステージング環境で行います。");
  });

  it.each([undefined, "TRUE", "1", "yes", ""])(
    "本番以外でもフラグが文字列 true でなければ（%p）、必要な設定と使える環境を返す",
    (dataSyncImportEnabled) => {
      expect(syncImportUnavailableReason({ dataSyncImportEnabled, vercelEnv: "preview" })).toBe(
        "この環境では取り込めません。取り込みは、DATA_SYNC_IMPORT_ENABLED を true にした開発・ステージング環境で行います。",
      );
    },
  );

  it.each(["preview", undefined])(
    "フラグがあり、かつ本番でなければ（VERCEL_ENV: %p）理由は無い",
    (vercelEnv) => {
      expect(syncImportUnavailableReason({ dataSyncImportEnabled: "true", vercelEnv })).toBeNull();
    },
  );
});

describe("assertSyncImportAllowed", () => {
  it("許可されない環境では SyncImportForbiddenError を投げる", () => {
    expect(() =>
      assertSyncImportAllowed({ dataSyncImportEnabled: "true", vercelEnv: "production" }),
    ).toThrow(SyncImportForbiddenError);
  });

  it("許可される環境では何も投げない", () => {
    expect(() =>
      assertSyncImportAllowed({ dataSyncImportEnabled: "true", vercelEnv: "preview" }),
    ).not.toThrow();
  });
});
