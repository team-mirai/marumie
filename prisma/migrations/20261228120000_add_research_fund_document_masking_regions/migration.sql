-- 公開領収書でマスクした箇所の位置と種類を持たせる（#2319）
-- 既存データの変換はしない（NULL は「位置が保存されていない」。作り直したときに入る）。

-- AlterTable
ALTER TABLE "research_fund_documents" ADD COLUMN     "masking_regions" JSONB;
