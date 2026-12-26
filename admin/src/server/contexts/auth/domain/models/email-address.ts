const MAX_LENGTH = 255;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export namespace EmailAddressModel {
  export function normalize(email: string): string | null {
    const normalized = email.trim().toLowerCase();
    if (normalized.length > MAX_LENGTH || !EMAIL_PATTERN.test(normalized)) return null;
    return normalized;
  }
}
