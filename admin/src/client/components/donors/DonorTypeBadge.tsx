import type { DonorType } from "@/server/contexts/report/domain/models/donor";
import { cn, resolveDonorTypeBadge } from "@/client/lib";

interface DonorTypeBadgeProps {
  donorType: DonorType;
}

export function DonorTypeBadge({ donorType }: DonorTypeBadgeProps) {
  const badge = resolveDonorTypeBadge(donorType);
  return (
    <span
      className={cn(
        "inline-block rounded-full border-[1.5px] px-3 py-[3px] text-[11px] font-bold leading-none whitespace-nowrap",
        badge.className,
      )}
    >
      {badge.label}
    </span>
  );
}
