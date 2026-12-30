import { type NextRequest, NextResponse } from "next/server";
import { requireRoleResponse } from "@/server/contexts/auth/presentation/loaders/require-role-response";
import { RF_ERROR_CODES } from "@/server/contexts/research-fund/domain/types/validation";
import { loadDocumentPage } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";

export const maxDuration = 60;

const INVALID_STATUS: Record<string, number> = {
  [RF_ERROR_CODES.DOCUMENT_IMAGE_REPLACED]: 409,
  [RF_ERROR_CODES.DOCUMENT_PAGE_NOT_FOUND]: 416,
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ documentId: string; page: string }> },
) {
  const denied = await requireRoleResponse("research_fund");
  if (denied) return denied;
  const { documentId, page } = await params;
  const query = request.nextUrl.searchParams;
  try {
    const result = await loadDocumentPage(query.get("politicianId") ?? "", {
      bookId: query.get("bookId") ?? "",
      documentId,
      version: query.get("version") === "masked" ? "masked" : "original",
      imageVersion: query.get("image") ?? "",
      page: Number(page),
      thumbnail: query.get("size") === "thumbnail",
    });
    if (!result) return new NextResponse("現在の対象帳簿を選択し直してください", { status: 404 });
    if (result.status === "invalid") {
      const [error] = result.errors;
      return new NextResponse(error.message, {
        status: INVALID_STATUS[error.code] ?? 404,
      });
    }
    return new NextResponse(Buffer.from(result.value.jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Page-Count": String(result.value.pageCount),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Research fund document page error:", error);
    return new NextResponse("書類を表示できません。時間をおいて再度お試しください", {
      status: 503,
    });
  }
}
