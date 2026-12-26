"use client";
import "client-only";

import { useState } from "react";
import { downloadResearchFundCsv } from "@/server/contexts/research-fund/presentation/loaders/download-research-fund-csv";

interface Props {
  pathSlug: string;
  financialYear: number;
  className?: string;
  label?: string;
}

export default function ResearchFundCsvDownloadLink({
  pathSlug,
  financialYear,
  className = "",
  label = "すべての支出をCSVでダウンロード",
}: Props) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    if (isDownloading) return;

    setIsDownloading(true);
    try {
      const result = await downloadResearchFundCsv(pathSlug, financialYear);

      if (result.success && result.data) {
        // why: Excel は BOM の無い UTF-8 の CSV を文字化けさせる
        const blob = new Blob([`\uFEFF${result.data}`], {
          type: "text/csv;charset=utf-8;",
        });

        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = result.filename ?? "research_fund.csv";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } else {
        alert(result.error ?? "ダウンロードに失敗しました");
      }
    } catch (error) {
      console.error("Download failed:", error);
      alert("ダウンロードに失敗しました");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={isDownloading}
      className={`cursor-pointer rounded-md bg-white px-4 py-3 text-sm font-bold text-[#238778] transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {isDownloading ? "ダウンロード中..." : label}
    </button>
  );
}
