import type { OrganizationKind } from "@/server/contexts/public-finance/domain/models/organization-kind";

export type OrganizationData = {
  slug: string;
  orgName: string | null;
  displayName: string;
  kind: OrganizationKind;
  hasPhoto: boolean;
};

export type OrganizationsResponse = {
  default: string | null;
  organizations: OrganizationData[];
};
