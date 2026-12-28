import "server-only";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { PoliticianForm } from "@/client/components/politicians/PoliticianForm";
import { loadPoliticalOrganizationsData } from "@/server/contexts/shared/presentation/loaders/load-political-organizations-data";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";

export default async function NewPoliticianPage() {
  await requireRolePage("admin");
  const organizations = await loadPoliticalOrganizationsData();
  return (
    <div>
      <PageHeader label="Politicians" title="議員室を追加" />
      <PoliticianForm
        organizations={organizations.map(({ id, displayName }) => ({ id, displayName }))}
      />
    </div>
  );
}
