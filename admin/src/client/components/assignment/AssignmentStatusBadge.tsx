import { cn, resolveAssignmentStatusBadge } from "@/client/lib";

interface AssignmentStatusBadgeProps {
  assigned: boolean;
}

export function AssignmentStatusBadge({ assigned }: AssignmentStatusBadgeProps) {
  const badge = resolveAssignmentStatusBadge(assigned);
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
