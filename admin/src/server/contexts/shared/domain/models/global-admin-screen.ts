export const POLITICIAN_LIST_SCREEN = "/politicians";

const GLOBAL_ADMIN_SCREENS: readonly string[] = [
  POLITICIAN_LIST_SCREEN,
  "/politicians/new",
  "/political-organizations",
  "/political-organizations/new",
  "/users",
  "/sync-export",
  "/sync-import",
  "/research-fund-sync-export",
  "/research-fund-sync-import",
  "/public-receipt-regeneration",
];

export function isGlobalAdminScreen(pathname: string): boolean {
  return GLOBAL_ADMIN_SCREENS.includes(pathname);
}
