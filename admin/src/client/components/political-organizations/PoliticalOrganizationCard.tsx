import Link from "next/link";
import { Button } from "@/client/components/ui";
import { formatDate } from "@/client/lib";
import { DeletePoliticalOrganizationButton } from "@/client/components/political-organizations/DeletePoliticalOrganizationButton";
import type { PoliticalOrganization } from "@/shared/models/political-organization";

interface PoliticalOrganizationCardProps {
  organization: PoliticalOrganization;
  canEdit: boolean;
  canDelete: boolean;
}

export function PoliticalOrganizationCard({
  organization,
  canEdit,
  canDelete,
}: PoliticalOrganizationCardProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-5 rounded-lg border border-border bg-card px-[26px] py-[22px]">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-[17px] font-bold leading-snug tracking-[0.04em] text-foreground">
            {organization.displayName}
          </h3>
          <span className="font-latin inline-block rounded-full bg-accent px-3 py-0.5 text-[11px] font-bold leading-[1.6] text-accent-foreground">
            {organization.slug}
          </span>
        </div>
        {organization.description && (
          <p className="mt-2 text-[13px] text-muted-foreground">{organization.description}</p>
        )}
        <div className="font-latin mt-2.5 text-xs text-subtle-foreground">
          作成日: {formatDate(organization.createdAt)}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button variant="outline" size="sm" className="text-xs" asChild>
          <Link href={`/political-organizations/${organization.id}`}>
            {canEdit ? "編集" : "閲覧"}
          </Link>
        </Button>
        {canDelete && (
          <DeletePoliticalOrganizationButton
            orgId={BigInt(organization.id)}
            orgName={organization.displayName}
          />
        )}
      </div>
    </div>
  );
}
