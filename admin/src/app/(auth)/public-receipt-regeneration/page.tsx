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
        label="Public Receipts"
        title="公開領収書の作り直し"
        description="全議員室の公開領収書（個人情報をマスクした PDF）を、まとめて作り直します。"
      />
      <section
        aria-labelledby="public-receipt-regeneration-usage"
        className="mb-6 rounded-lg border border-border bg-card p-6 text-sm"
      >
        <h2 id="public-receipt-regeneration-usage" className="mb-2 font-bold">
          どんなときに使うか
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>マスクする対象（隠す個人情報の種類）の決まりを変えたあと</li>
          <li>マスクの仕方（文字の読み取りや塗りつぶしの処理）を直したあと</li>
        </ul>
        <p className="mt-2 text-muted-foreground">
          特定の書類だけを直したいときは、帳簿の仕訳の画面から書類ごとに作り直せます。確認済みはすべて未確認に戻るので、それ以外の理由では使わないでください。
        </p>
      </section>
      <PublicReceiptRegeneration progress={progress} />
    </div>
  );
}
