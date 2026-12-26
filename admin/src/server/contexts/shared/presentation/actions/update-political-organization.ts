"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { PrismaPoliticalOrganizationRepository } from "@/server/contexts/shared/infrastructure/repositories/prisma-political-organization.repository";
import { UpdatePoliticalOrganizationUsecase } from "@/server/contexts/shared/application/usecases/update-political-organization-usecase";
import { WebappCacheInvalidator } from "@/server/contexts/shared/infrastructure/services/webapp-cache-invalidator";
import { requirePoliticalFundWriter } from "@/server/contexts/auth/presentation/loaders/require-political-fund-writer";
import { PoliticalOrganizationInputError } from "@/server/contexts/shared/domain/errors/political-organization-input-error";

export interface UpdatePoliticalOrganizationData {
  displayName: string;
  orgName?: string;
  slug: string;
  description?: string;
  websiteUrl?: string;
  snsUrls?: string[];
}

export async function updatePoliticalOrganization(
  id: string,
  data: UpdatePoliticalOrganizationData,
) {
  await requirePoliticalFundWriter(id);

  try {
    const organizationId = parseInt(id, 10);

    if (Number.isNaN(organizationId)) {
      throw new Error("Invalid organization ID");
    }

    const repository = new PrismaPoliticalOrganizationRepository(prisma);
    const usecase = new UpdatePoliticalOrganizationUsecase(
      repository,
      new WebappCacheInvalidator(),
    );
    const { cacheWarning } = await usecase.execute(BigInt(organizationId), data);

    revalidatePath("/political-organizations");
    return { success: true as const, cacheWarning };
  } catch (error) {
    console.error("Error updating political organization:", error);
    // why: Next.js は本番でサーバーアクションが投げた例外のメッセージを伏せるので、入力の誤りを画面に出すには結果で返す
    return { success: false as const, error: toErrorMessage(error) };
  }
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.includes("Record to update not found")) {
    return "政治団体が見つかりません";
  }
  if (error instanceof Error && error.message.includes("Unique constraint")) {
    return "このスラッグは既に使用されています";
  }
  if (error instanceof PoliticalOrganizationInputError) return error.message;
  return "政治団体の更新に失敗しました";
}
