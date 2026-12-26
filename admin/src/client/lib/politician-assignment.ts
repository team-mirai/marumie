export function assignedPoliticianNames(
  assignedPoliticianIds: readonly string[],
  politicians: readonly { id: string; name: string }[],
): string[] {
  const assigned = new Set(assignedPoliticianIds);
  return politicians.filter((p) => assigned.has(p.id)).map((p) => p.name);
}

export function togglePoliticianAssignment(
  assignedPoliticianIds: readonly string[],
  politicianId: string,
  checked: boolean,
  politicians: readonly { id: string }[],
): string[] {
  const next = new Set(assignedPoliticianIds);
  if (checked) next.add(politicianId);
  else next.delete(politicianId);
  const listedIds = new Set(politicians.map((p) => p.id));
  return [
    ...politicians.filter((p) => next.has(p.id)).map((p) => p.id),
    ...[...next].filter((id) => !listedIds.has(id)),
  ];
}
