"use client";
import "client-only";

import { useState } from "react";
import { saveOrganizationProfile } from "@/server/contexts/report/presentation/actions/save-organization-profile";
import type { OrganizationReportProfile } from "@/server/contexts/report/domain/models/organization-report-profile";
import { BasicInfoSection } from "@/client/components/report-profile/BasicInfoSection";
import { CarryoverSection } from "@/client/components/report-profile/CarryoverSection";
import { RepresentativeSection } from "@/client/components/report-profile/RepresentativeSection";
import { ContactPersonsSection } from "@/client/components/report-profile/ContactPersonsSection";
import { OrganizationTypeSection } from "@/client/components/report-profile/OrganizationTypeSection";
import { FundManagementSection } from "@/client/components/report-profile/FundManagementSection";
import { DietMemberRelationSection } from "@/client/components/report-profile/DietMemberRelationSection";
import type { OrganizationReportProfileFormData } from "@/server/contexts/report/presentation/schemas/organization-report-profile.schema";
import { useUnsavedInput } from "@/client/lib/unsaved-changes";
import { Button } from "@/client/components/ui";

interface ReportProfileFormProps {
  politicalOrganizationId: string;
  financialYear: number;
  initialData: OrganizationReportProfile | null;
}

export function ReportProfileForm({
  politicalOrganizationId,
  financialYear,
  initialData,
}: ReportProfileFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [success, setSuccess] = useState(false);

  const [formData, setFormData] = useState<OrganizationReportProfileFormData>({
    id: initialData?.id,
    politicalOrganizationId,
    financialYear,
    officialName: initialData?.officialName ?? "",
    officialNameKana: initialData?.officialNameKana ?? "",
    officeAddress: initialData?.officeAddress ?? "",
    officeAddressBuilding: initialData?.officeAddressBuilding ?? "",
    details: initialData?.details ?? {},
  });

  const { id: _id, ...input } = formData;
  const { markSaved } = useUnsavedInput(input);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setValidationErrors([]);
    setSuccess(false);

    try {
      const result = await saveOrganizationProfile({
        id: formData.id,
        politicalOrganizationId: formData.politicalOrganizationId,
        financialYear: formData.financialYear,
        officialName: formData.officialName || null,
        officialNameKana: formData.officialNameKana || null,
        officeAddress: formData.officeAddress || null,
        officeAddressBuilding: formData.officeAddressBuilding || null,
        details: formData.details,
      });

      if (!result.success) {
        setValidationErrors(result.errors);
        return;
      }

      setSuccess(true);
      markSaved();
      setFormData((prev: OrganizationReportProfileFormData) => ({
        ...prev,
        id: result.profile.id,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setIsLoading(false);
    }
  };

  const updateFormData = (updates: Partial<OrganizationReportProfileFormData>) => {
    setFormData((prev: OrganizationReportProfileFormData) => ({
      ...prev,
      ...updates,
    }));
  };

  const updateDetails = (updates: Partial<OrganizationReportProfileFormData["details"]>) => {
    setFormData((prev: OrganizationReportProfileFormData) => ({
      ...prev,
      details: { ...prev.details, ...updates },
    }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-financial-year={financialYear}>
      {error && (
        <div className="rounded-lg border border-destructive bg-destructive-hover p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {validationErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-destructive bg-destructive-hover p-3 text-sm text-destructive"
        >
          <p>入力内容に誤りがあるため保存できませんでした</p>
          <ul className="mt-1 list-disc pl-5">
            {validationErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-primary-active bg-accent p-3 text-sm text-accent-foreground">
          保存しました
        </div>
      )}

      <BasicInfoSection formData={formData} updateFormData={updateFormData} />

      <CarryoverSection details={formData.details} updateDetails={updateDetails} />

      <RepresentativeSection details={formData.details} updateDetails={updateDetails} />

      <ContactPersonsSection details={formData.details} updateDetails={updateDetails} />

      <OrganizationTypeSection details={formData.details} updateDetails={updateDetails} />

      <FundManagementSection details={formData.details} updateDetails={updateDetails} />

      <DietMemberRelationSection details={formData.details} updateDetails={updateDetails} />

      <div className="flex gap-3 pt-4">
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "保存中..." : "保存"}
        </Button>
      </div>
    </form>
  );
}
