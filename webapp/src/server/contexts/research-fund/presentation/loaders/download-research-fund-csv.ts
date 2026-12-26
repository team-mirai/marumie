"use server";

import "server-only";

import {
  buildResearchFundCsv,
  buildResearchFundCsvFilename,
} from "@/server/contexts/research-fund/domain/services/research-fund-csv";
import { loadResearchFundPageByPath } from "@/server/contexts/research-fund/presentation/loaders/load-research-fund-page-by-path";

interface DownloadResearchFundCsvResult {
  success: boolean;
  data?: string;
  filename?: string;
  error?: string;
}

export async function downloadResearchFundCsv(
  pathSlug: string,
  financialYear: number,
): Promise<DownloadResearchFundCsvResult> {
  try {
    const page = await loadResearchFundPageByPath({ pathSlug, financialYear });
    if (!page) {
      return { success: false, error: "公開中のデータが見つかりませんでした" };
    }

    return {
      success: true,
      data: buildResearchFundCsv(page.data.expenses),
      filename: buildResearchFundCsvFilename(page.data.politician.slug, financialYear),
    };
  } catch (error) {
    console.error("Research fund CSV download error:", error);
    return { success: false, error: "CSVのダウンロードに失敗しました" };
  }
}
