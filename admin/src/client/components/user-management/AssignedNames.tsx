import type { AssignmentOption } from "@/client/components/user-management/AssignmentCheckboxes";
import { assignedNames } from "@/client/lib";

export function AssignedNames({
  assignedIds,
  options,
}: {
  assignedIds: readonly string[];
  options: readonly AssignmentOption[];
}) {
  const names = assignedNames(assignedIds, options);
  if (names.length === 0) return <span className="text-xs text-muted-foreground">なし</span>;
  return <span className="text-[13px] text-foreground">{names.join("、")}</span>;
}
