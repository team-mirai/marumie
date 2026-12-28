-- 原本と公開領収書を見比べて「確認済み」にした記録を持たせる（#2326）
-- 既存データの変換はしない（NULL は未確認）。

-- AlterTable
ALTER TABLE "research_fund_documents" ADD COLUMN     "masking_confirmed_at" TIMESTAMP(3),
ADD COLUMN     "masking_confirmed_by_id" TEXT;

-- AddForeignKey
ALTER TABLE "research_fund_documents" ADD CONSTRAINT "research_fund_documents_masking_confirmed_by_id_fkey" FOREIGN KEY ("masking_confirmed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
