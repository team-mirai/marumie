import { type NextRequest, NextResponse } from "next/server";
import { requireRoleResponse } from "@/server/contexts/auth/presentation/loaders/require-role-response";
import { loadPoliticianDocument } from "@/server/contexts/research-fund/presentation/loaders/load-politician-document";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ documentId: string }> },
) {
  const unauthorized = await requireRoleResponse("research_fund");
  if (unauthorized) return unauthorized;
  const { documentId } = await params;
  const bookId = request.nextUrl.searchParams.get("bookId") ?? "";
  const politicianId = request.nextUrl.searchParams.get("politicianId") ?? "";
  try {
    const document = await loadPoliticianDocument(politicianId, bookId, documentId);
    if (!document) return new NextResponse("書類が見つかりません", { status: 404 });
    return NextResponse.redirect(document.signedUrl, {
      headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
    });
  } catch {
    return new NextResponse("書類を表示できません。ストレージ設定を確認してください。", {
      status: 503,
    });
  }
}
