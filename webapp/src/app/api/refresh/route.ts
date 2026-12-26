import "server-only";
import { revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const refreshToken = request.headers.get("x-refresh-token");
    const expectedToken = process.env.DATA_REFRESH_TOKEN;

    if (!expectedToken) {
      console.error("DATA_REFRESH_TOKEN not configured");
      return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
    }

    if (!refreshToken || refreshToken !== expectedToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    revalidateTag("transactions-page-data", "max");
    revalidateTag("transactions-for-csv", "max");
    revalidateTag("top-page-data", "max");
    revalidateTag("organizations", "max");
    // why: revalidateTag の "max" は古いデータを返しつつ裏で作り直すので、
    // 同じタグの sitemap が公開前の一覧で作り直されて固まる
    revalidateTag("research-fund-page-data", { expire: 0 });

    return NextResponse.json({
      success: true,
      message: "Cache refreshed successfully",
    });
  } catch (error) {
    console.error("Cache refresh error:", error);
    return NextResponse.json({ error: "Failed to refresh cache" }, { status: 500 });
  }
}
