"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PayeeForm } from "@/client/components/research-fund/PayeeForm";
import { Card, CardContent } from "@/client/components/ui";
import type { Payee, PayeeFormInput } from "@/server/contexts/research-fund/domain/models/payee";
import { savePayee } from "@/server/contexts/research-fund/presentation/actions/manage-payees";
import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";

export function PayeeEditForm({
  payee,
  usageCount,
  target,
}: {
  payee: Payee;
  usageCount: number;
  target: Extract<AdminTarget, { kind: "research-fund" }>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function save(input: PayeeFormInput, markSaved: () => void) {
    startTransition(async () => {
      try {
        const result = await savePayee(target.politicianId, target.bookId, payee.id, input);
        if (!result.success) {
          toast.error(result.error);
          return;
        }
        markSaved();
        toast.success(`支払先「${result.payee.name}」を保存しました`);
        router.refresh();
      } catch {
        toast.error("通信に失敗しました。再度お試しください");
      }
    });
  }
  return (
    <Card className="mb-6 max-w-2xl">
      <CardContent className="space-y-4 p-6">
        <p className="text-xs text-muted-foreground">
          {usageCount > 0
            ? `この帳簿でこの支払先に紐づいた${usageCount}件の仕訳を含め、紐づけたすべての仕訳に反映されます。`
            : "保存すると、紐づけたすべての仕訳に反映されます。"}
        </p>
        <PayeeForm
          key={`${payee.id}:${payee.name}:${payee.postalCode}:${payee.address}:${payee.invoiceRegistrationNumber}`}
          initial={payee}
          target={target}
          pending={pending}
          submitLabel="保存"
          onSubmit={save}
        />
      </CardContent>
    </Card>
  );
}
