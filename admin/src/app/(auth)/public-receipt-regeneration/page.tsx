import "server-only";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { PublicReceiptRegeneration } from "@/client/components/research-fund/PublicReceiptRegeneration";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";
import { loadDocumentMaskingRegenerationProgress } from "@/server/contexts/research-fund/presentation/loaders/load-document-masking";

export default async function PublicReceiptRegenerationPage() {
  await requireRolePage("admin");
  const progress = await loadDocumentMaskingRegenerationProgress();

  return (
    <div>
      <PageHeader
        label="Masking"
        title="公開領収書の作り直し"
        description="マスクする対象の決まりを変えたあとに、全議員室の公開領収書を作り直します"
      />
      <PublicReceiptRegeneration progress={progress} />
    </div>
  );
}
