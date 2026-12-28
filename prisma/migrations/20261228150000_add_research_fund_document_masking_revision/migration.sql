-- 公開領収書のマスク箇所を、言葉で伝えて部分的に修正した記録を持たせる（#2321）
-- 既存データの変換はしない（NULL は修正していない）。

-- AlterTable
ALTER TABLE "research_fund_documents" ADD COLUMN     "masking_revision" JSONB;
