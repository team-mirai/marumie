export function assignedNames(
  assignedIds: readonly string[],
  options: readonly { id: string; name: string }[],
): string[] {
  const assigned = new Set(assignedIds);
  return options.filter((option) => assigned.has(option.id)).map((option) => option.name);
}

export function toggleAssignment(
  assignedIds: readonly string[],
  id: string,
  checked: boolean,
  options: readonly { id: string }[],
): string[] {
  const next = new Set(assignedIds);
  if (checked) next.add(id);
  else next.delete(id);
  const listedIds = new Set(options.map((option) => option.id));
  return [
    ...options.filter((option) => next.has(option.id)).map((option) => option.id),
    ...[...next].filter((nextId) => !listedIds.has(nextId)),
  ];
}
