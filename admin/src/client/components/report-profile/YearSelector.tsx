"use client";
import "client-only";

import { useRouter } from "next/navigation";
import { Label, NativeSelect } from "@/client/components/ui";
import { buildReportProfileYearOptions } from "@/client/lib/report-profile-year-options";

interface YearSelectorProps {
  orgId: string;
  financialYear: number;
  currentYear: number;
}

export function YearSelector({ orgId, financialYear, currentYear }: YearSelectorProps) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-3">
      <Label htmlFor="financial-year">報告年</Label>
      <NativeSelect
        id="financial-year"
        key={financialYear}
        className="font-latin w-32"
        defaultValue={financialYear}
        onChange={(e) => {
          router.push(`/political-organizations/${orgId}/report-profile?year=${e.target.value}`);
        }}
      >
        {buildReportProfileYearOptions(currentYear, financialYear).map((y) => (
          <option key={y} value={y}>
            {y}年
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
