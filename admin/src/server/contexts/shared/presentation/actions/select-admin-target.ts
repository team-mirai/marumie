"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { findChoiceOf } from "@/server/contexts/shared/domain/models/admin-target-choice";
import { destinationAfterSwitch } from "@/server/contexts/shared/domain/models/admin-target-destination";
import { requireRole } from "@/server/contexts/auth/presentation/loaders/require-role";
import { loadAdminTargets } from "@/server/contexts/shared/presentation/loaders/load-admin-targets";

export async function selectAdminTarget(key: string, pathname: string) {
  await requireRole("political_fund", "research_fund");
  const { targets, choices, currentTarget, cookieName } = await loadAdminTargets();
  const target = targets.find((item) => item.key === key);
  if (!target)
    return { success: false as const, error: "対象が見つかりません。再読み込みしてください" };
  (await cookies()).set(cookieName, key, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/(auth)", "layout");
  const destination = destinationAfterSwitch({
    pathname,
    from: currentTarget,
    to: target,
    writable: findChoiceOf(choices, target)?.writable ?? false,
  });
  return { success: true as const, destination };
}
