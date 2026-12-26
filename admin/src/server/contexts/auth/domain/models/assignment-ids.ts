const ASSIGNMENT_ID_PATTERN = /^[1-9]\d{0,18}$/;
const MAX_BIGINT_ID = BigInt("9223372036854775807");

const isAssignmentId = (id: string): boolean =>
  ASSIGNMENT_ID_PATTERN.test(id) && BigInt(id) <= MAX_BIGINT_ID;

const compareNumericIds = (a: string, b: string): number =>
  a.length - b.length || a.localeCompare(b);

export function normalizeAssignmentIds(ids: readonly string[], targetName: string): string[] {
  const invalid = ids.filter((id) => !isAssignmentId(id));
  if (invalid.length > 0) {
    throw new Error(`${targetName}の ID が不正です: ${invalid.join(", ")}`);
  }
  return [...new Set(ids)].sort(compareNumericIds);
}
