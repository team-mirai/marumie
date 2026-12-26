export const MAX_SNS_URLS = 20;
const MAX_URL_LENGTH = 2048;

export function isHttpUrl(value: string) {
  if (value.length > MAX_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !!url.hostname;
  } catch {
    return false;
  }
}
