-- 相殺項目（offset_income / offset_expense）を取引種別から外す（#1500）
-- 既存の相殺の取引は本番・ステージングとも削除済み。残っていれば型の変換で失敗し、マイグレーションは適用されない
CREATE TYPE "TransactionType_new" AS ENUM ('income', 'expense', 'non_cash_journal');

ALTER TABLE "transactions" ALTER COLUMN "transaction_type" TYPE "TransactionType_new"
USING ("transaction_type"::text::"TransactionType_new");

DROP TYPE "TransactionType";
ALTER TYPE "TransactionType_new" RENAME TO "TransactionType";
