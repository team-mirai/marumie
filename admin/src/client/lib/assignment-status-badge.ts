interface AssignmentStatusBadge {
  label: string;
  className: string;
}

export function resolveAssignmentStatusBadge(assigned: boolean): AssignmentStatusBadge {
  if (assigned) {
    return {
      label: "紐付け済み",
      className: "border-primary-active text-primary-active bg-accent",
    };
  }
  return {
    label: "未紐付け",
    className: "border-subtle-foreground text-muted-foreground bg-secondary",
  };
}
