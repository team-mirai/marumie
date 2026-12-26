import type {
  CreateOrganizationReportProfileInput,
  OrganizationReportProfile,
  UpdateOrganizationReportProfileInput,
} from "@/server/contexts/report/domain/models/organization-report-profile";

export interface IOrganizationReportProfileRepository {
  findByOrganizationIdAndYear(
    politicalOrganizationId: string,
    financialYear: number,
  ): Promise<OrganizationReportProfile | null>;

  getOrganizationSlug(politicalOrganizationId: string): Promise<string | null>;

  create(input: CreateOrganizationReportProfileInput): Promise<OrganizationReportProfile>;

  update(
    id: string,
    input: UpdateOrganizationReportProfileInput,
  ): Promise<OrganizationReportProfile>;
}
