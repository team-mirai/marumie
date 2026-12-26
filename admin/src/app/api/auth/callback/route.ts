import "server-only";
import { NextResponse } from "next/server";
import { exchangeCodeForSession } from "@/server/contexts/auth/presentation/actions/exchange-code-for-session";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    try {
      const result = await exchangeCodeForSession(code);

      if (result.ok) {
        if (result.requiresPasswordSetup) {
          return NextResponse.redirect(`${origin}/auth/setup`);
        }

        return NextResponse.redirect(`${origin}/`);
      }

      console.error("Auth callback error:", result.error);
      return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(result.error)}`);
    } catch (e) {
      console.error("Auth callback exception:", e);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_error`);
}
