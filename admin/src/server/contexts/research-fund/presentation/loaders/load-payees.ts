import "server-only";
import { notFound } from "next/navigation";
import { prisma } from "@/server/contexts/shared/infrastructure/prisma";
import { ListPayeesUsecase } from "@/server/contexts/research-fund/application/usecases/list-payees-usecase";
import { PrismaPayeeRepository } from "@/server/contexts/research-fund/infrastructure/repositories/prisma-payee.repository";
import { requireJournalTarget } from "@/server/contexts/research-fund/presentation/loaders/load-journal-review";

export async function loadPayees(politicianId: string, bookId: string) {
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) notFound();
  const payees = await new ListPayeesUsecase(new PrismaPayeeRepository(prisma)).execute(
    target.politicianId,
    target.bookId,
  );
  return { payees, target };
}

export async function loadPayeeCreateForm(politicianId: string, bookId: string) {
  const target = await requireJournalTarget(politicianId, bookId);
  if (!target) notFound();
  return { target };
}
