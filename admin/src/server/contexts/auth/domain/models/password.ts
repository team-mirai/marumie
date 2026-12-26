export type PasswordValidationResult =
  { valid: true; error?: undefined } | { valid: false; error: string };

export interface Password {
  value: string;
}

const MIN_LENGTH = 6;

// why: Supabase Auth はパスワードを bcrypt でハッシュし、bcrypt は 72 バイトまでしか使わない
const MAX_LENGTH = 72;

export const Password = {
  MIN_LENGTH,
  MAX_LENGTH,

  validate(password: string): PasswordValidationResult {
    if (!password || password.trim().length < MIN_LENGTH) {
      return {
        valid: false,
        error: `パスワードは${MIN_LENGTH}文字以上で設定してください`,
      };
    }

    if (password.length > MAX_LENGTH) {
      return {
        valid: false,
        error: `パスワードは${MAX_LENGTH}文字以内で設定してください`,
      };
    }

    return { valid: true };
  },
};
