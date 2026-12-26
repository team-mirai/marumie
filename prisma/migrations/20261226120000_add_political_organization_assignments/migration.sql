-- 政治資金の書き込みを担当の政治団体に絞るため、ユーザーと招待（予約）に担当の政治団体を持たせる（#2249）
-- 既存データの変換はしない（admin がユーザー管理画面から担当を付ける）。

-- CreateTable
CREATE TABLE "user_invitation_political_organizations" (
    "invitation_id" TEXT NOT NULL,
    "political_organization_id" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "user_political_organization_assignments" (
    "user_id" TEXT NOT NULL,
    "political_organization_id" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "user_invitation_political_organizations_political_organizat_idx" ON "user_invitation_political_organizations"("political_organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_invitation_political_organizations_invitation_id_polit_key" ON "user_invitation_political_organizations"("invitation_id", "political_organization_id");

-- CreateIndex
CREATE INDEX "user_political_organization_assignments_political_organizat_idx" ON "user_political_organization_assignments"("political_organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_political_organization_assignments_user_id_political_o_key" ON "user_political_organization_assignments"("user_id", "political_organization_id");

-- AddForeignKey
ALTER TABLE "user_invitation_political_organizations" ADD CONSTRAINT "user_invitation_political_organizations_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "user_invitations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invitation_political_organizations" ADD CONSTRAINT "user_invitation_political_organizations_political_organiza_fkey" FOREIGN KEY ("political_organization_id") REFERENCES "political_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_political_organization_assignments" ADD CONSTRAINT "user_political_organization_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_political_organization_assignments" ADD CONSTRAINT "user_political_organization_assignments_political_organiza_fkey" FOREIGN KEY ("political_organization_id") REFERENCES "political_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- EnableRowLevelSecurity
ALTER TABLE "user_invitation_political_organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_political_organization_assignments" ENABLE ROW LEVEL SECURITY;
