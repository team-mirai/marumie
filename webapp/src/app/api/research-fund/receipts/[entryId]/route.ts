import "server-only";
import { NextResponse } from "next/server";
import { loadResearchFundReceiptUrl } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-receipt";

// why: Supabase Storage の署名 URL は短時間で失効する
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ entryId: string }> }) {
  const { entryId } = await params;
  const signedUrl = await loadResearchFundReceiptUrl(entryId);
  if (!signedUrl) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(null, {
    status: 307,
    headers: { Location: signedUrl, "Cache-Control": "no-store" },
  });
}
