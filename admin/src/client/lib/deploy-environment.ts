const BASE_PAGE_TITLE = "まる見え政治資金 - 管理画面";

// why: Vercel のカスタム環境では VERCEL_ENV が PR の Preview と同じ "preview" になり、環境名は VERCEL_TARGET_ENV にだけ入る
const STAGING_TARGET_ENV = "staging";

// why: Vercel の VERCEL_TARGET_ENV はブラウザから読めないので、next.config.ts がビルド時に埋め込む
export const DEPLOY_TARGET_ENV = process.env.NEXT_PUBLIC_DEPLOY_TARGET_ENV || undefined;

export function isStagingTargetEnv(targetEnv: string | undefined): boolean {
  return targetEnv === STAGING_TARGET_ENV;
}

export function buildAdminPageTitle(targetEnv: string | undefined): string {
  return isStagingTargetEnv(targetEnv) ? `[stg] ${BASE_PAGE_TITLE}` : BASE_PAGE_TITLE;
}
