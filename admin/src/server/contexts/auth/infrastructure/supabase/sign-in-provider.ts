import "server-only";

import type { Session } from "@supabase/supabase-js";
import type { SignInProvider } from "@/server/contexts/auth/domain/models/auth-session";

function decodeAmrMethods(accessToken: string): string[] | null {
  const payloadSegment = accessToken.split(".")[1];
  if (!payloadSegment) {
    return null;
  }

  try {
    const payload: unknown = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8"));
    if (typeof payload !== "object" || payload === null) {
      return null;
    }
    const amr = (payload as { amr?: unknown }).amr;
    if (!Array.isArray(amr)) {
      return null;
    }
    const methods = amr
      .map((entry) =>
        typeof entry === "object" && entry !== null
          ? (entry as { method?: unknown }).method
          : undefined,
      )
      .filter((method): method is string => typeof method === "string");
    return methods.length > 0 ? methods : null;
  } catch {
    return null;
  }
}

// why: Supabase の app_metadata.provider は最初に登録したプロバイダーのままで、あとから Google をリンクしても "email" のままなので、
// このサインインの認証方式が入る amr クレームだけで判定する（https://supabase.com/docs/guides/auth/jwt-fields）
export function resolveSignInProvider(session: Session): SignInProvider {
  const methods = decodeAmrMethods(session.access_token);

  if (methods === null) {
    return "indeterminate";
  }

  if (methods.includes("oauth")) {
    return "google";
  }
  if (methods.includes("password")) {
    return "password";
  }
  if (methods.includes("invite")) {
    return "invite";
  }
  return null;
}
