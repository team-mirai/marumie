import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { getMaintenanceHtml } from "@/client/templates/maintenance-html";

async function hashCredentials(credentials: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(credentials);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function performBasicAuth(request: NextRequest): Promise<NextResponse | null> {
  const basicAuthSecret = process.env.BASIC_AUTH_SECRET;

  if (!basicAuthSecret) {
    return null;
  }

  const authorizationHeader = request.headers.get("authorization");

  if (!authorizationHeader?.startsWith("Basic ")) {
    return new NextResponse("Authentication required", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="Secure Area"',
      },
    });
  }

  const base64Credentials = authorizationHeader.split(" ")[1];
  const credentials = atob(base64Credentials);

  const hashedCredentials = await hashCredentials(credentials);

  if (hashedCredentials !== basicAuthSecret) {
    return new NextResponse("Invalid credentials", {
      status: 401,
      headers: {
        "WWW-Authenticate": 'Basic realm="Secure Area"',
      },
    });
  }

  return null;
}

const pathsAuthenticatedByRouteHandler = ["/api/queues/", "/api/cron/"];

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const isMaintenanceMode = process.env.MAINTENANCE_MODE === "true";
  if (isMaintenanceMode) {
    const maintenanceMessage = process.env.MAINTENANCE_MESSAGE;
    const html = getMaintenanceHtml(maintenanceMessage);
    return new NextResponse(html, {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Retry-After": "3600",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  }

  // why: Supabase の PKCE フローは、パスワード再設定のリンクからルート URL に code を付けて戻すことがある
  const code = request.nextUrl.searchParams.get("code");
  if (code && request.nextUrl.pathname === "/") {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("code", code);
    return NextResponse.redirect(loginUrl);
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  if (pathsAuthenticatedByRouteHandler.some((path) => request.nextUrl.pathname.startsWith(path))) {
    return response;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        response = NextResponse.next({
          request: { headers: request.headers },
        });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 60 * 60 * 24 * 7,
            path: "/",
          });
        }
      },
    },
  });

  const publicPaths = [
    "/login",
    "/forgot-password",
    "/auth/callback",
    "/auth/setup",
    "/auth/reset-password",
    "/api/auth/callback",
  ];
  const isPublicPath = publicPaths.some((path) => request.nextUrl.pathname.startsWith(path));

  if (isPublicPath) {
    const basicAuthResponse = await performBasicAuth(request);
    if (basicAuthResponse) {
      return basicAuthResponse;
    }
  }

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!isPublicPath && !user) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    if (user && request.nextUrl.pathname.startsWith("/login")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  } catch {
    if (!isPublicPath) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  return response;
}

// why: 以前は拡張子の一致でも除外していて、`/political-organizations/1.png` のような動的ルートが認証を通らず、
// サーバーアクションを未認証で実行できた。除外は静的アセットのプレフィックスだけにする
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
