import { type NextRequest, NextResponse } from "next/server";
import { requireCronResponse } from "@/server/contexts/auth/presentation/loaders/require-cron-response";
import { recoverDocumentMasking } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";

// why: Vercel の関数は既定の実行時間を超えると打ち切られる
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const denied = requireCronResponse(request.headers.get("authorization"));
  if (denied) return denied;
  try {
    return NextResponse.json(await recoverDocumentMasking());
  } catch (error) {
    console.error("[document-masking] 取りこぼしの拾い直しに失敗しました", error);
    return NextResponse.json(
      { error: "公開用の版の作成の拾い直しに失敗しました" },
      { status: 500 },
    );
  }
}
