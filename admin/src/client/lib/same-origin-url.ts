export function sameOriginUrl(destination: unknown): string | null {
  if (typeof destination !== "string") return null;
  try {
    const url = new URL(destination, window.location.origin);
    return url.origin === window.location.origin ? url.href : null;
  } catch {
    return null;
  }
}
