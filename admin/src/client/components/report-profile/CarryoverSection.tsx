"use client";
import "client-only";

import { useId } from "react";
import {
  ORGANIZATION_REPORT_PROFILE_LIMITS as LIMITS,
  type OrganizationReportProfileDetails,
} from "@/server/contexts/report/domain/models/organization-report-profile";
import { Card, CardHeader, CardTitle, CardContent, Label, Input } from "@/client/components/ui";

interface CarryoverSectionProps {
  details: OrganizationReportProfileDetails;
  updateDetails: (updates: Partial<OrganizationReportProfileDetails>) => void;
}

export function CarryoverSection({ details, updateDetails }: CarryoverSectionProps) {
  const inputId = useId();
  const descriptionId = useId();

  return (
    <Card>
      <CardHeader>
        <CardTitle>収支総括</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Label htmlFor={inputId}>前年繰越額（円）</Label>
        <Input
          id={inputId}
          type="number"
          min={0}
          max={LIMITS.previousYearCarryover}
          step={1}
          value={details.previousYearCarryover ?? ""}
          onChange={(e) =>
            updateDetails({
              previousYearCarryover: e.target.value === "" ? undefined : Number(e.target.value),
            })
          }
          className="w-48"
          placeholder="0"
          aria-describedby={descriptionId}
        />
        <p id={descriptionId} className="text-muted-foreground text-sm">
          前年分の収支報告書の翌年繰越額を入力してください。未入力の場合は0円として出力されます
        </p>
      </CardContent>
    </Card>
  );
}
