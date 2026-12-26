import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";

export async function createSupabaseClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Missing required environment variables: SUPABASE_URL and SUPABASE_ANON_KEY");
  }

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      async getAll() {
        const { cookies } = await import("next/headers");
        const cookieStore = await cookies();
        return cookieStore.getAll();
      },
      async setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          const { cookies } = await import("next/headers");
          const cookieStore = await cookies();
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              maxAge: 60 * 60 * 24 * 7,
              path: "/",
            });
          }
        } catch {
          // why: Next.js の Server Component からは Cookie を書き込めず例外になる
        }
      },
    },
  });
}
