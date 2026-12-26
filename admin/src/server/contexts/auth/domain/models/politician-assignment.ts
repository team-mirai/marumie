const POLITICIAN_ID_PATTERN = /^[1-9]\d{0,18}$/;

const compareNumericIds = (a: string, b: string): number =>
  a.length - b.length || a.localeCompare(b);

export namespace PoliticianAssignmentModel {
  export function normalize(politicianIds: readonly string[]): string[] {
    const invalid = politicianIds.filter((id) => !POLITICIAN_ID_PATTERN.test(id));
    if (invalid.length > 0) {
      throw new Error(`議員の ID が不正です: ${invalid.join(", ")}`);
    }
    return [...new Set(politicianIds)].sort(compareNumericIds);
  }
}
