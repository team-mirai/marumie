"use client";
import "client-only";

import { useState } from "react";
import { Label, NativeSelect } from "@/client/components/ui";
import { SyncExportContentNote } from "@/client/components/sync-export/SyncExportContentNote";
import { SyncExportDownloadButton } from "@/client/components/sync-export/SyncExportDownloadButton";

interface OrganizationSyncExportFormProps {
  organizations: { id: string; displayName: string; slug: string }[];
}

export function OrganizationSyncExportForm({ organizations }: OrganizationSyncExportFormProps) {
  const [organizationId, setOrganizationId] = useState("");

  if (organizations.length === 0) {
    return <p className="text-sm text-muted-foreground">政治団体が登録されていません</p>;
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="organization-sync-export-target">政治団体</Label>
        <NativeSelect
          id="organization-sync-export-target"
          wrapperClassName="w-72"
          value={organizationId}
          onChange={(event) => setOrganizationId(event.target.value)}
        >
          <option value="">選んでください</option>
          {organizations.map((organization) => (
            <option key={organization.id} value={organization.id}>
              {organization.displayName}（{organization.slug}）
            </option>
          ))}
        </NativeSelect>
      </div>
      <SyncExportContentNote />
      <SyncExportDownloadButton politicalOrganizationId={organizationId || null} />
    </div>
  );
}
