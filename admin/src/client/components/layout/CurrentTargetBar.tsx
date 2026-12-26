import { ChangeTargetButton } from "@/client/components/layout/TargetSelector";
import type { OrganizationTarget } from "@/server/contexts/shared/domain/models/admin-target";

interface CurrentTargetBarProps {
  target: OrganizationTarget;
  note?: string;
}

export function CurrentTargetBar({ target, note }: CurrentTargetBarProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-ring bg-accent px-4 py-2.5 text-[13px] text-accent-foreground">
      <span className="font-bold">
        {target.name}／<span className="font-latin">{target.year}</span>年度
      </span>
      {note && <span className="text-muted-foreground">{note}</span>}
      <ChangeTargetButton />
    </div>
  );
}
