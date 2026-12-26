import { currentYearInJst, jstDateParts, todayInJst } from "@/shared/date/jst";

describe("jstDateParts", () => {
  it("UTC で前日でも、日本時間の年月日・時分を返す", () => {
    expect(jstDateParts(new Date("2026-12-31T23:30:00Z"))).toEqual({
      year: 2027,
      month: 1,
      day: 1,
      hours: 8,
      minutes: 30,
    });
  });

  it("日本時間の元日 0 時ちょうどで新しい年になる", () => {
    expect(jstDateParts(new Date("2026-12-31T14:59:00Z"))).toMatchObject({
      year: 2026,
      month: 12,
      day: 31,
      hours: 23,
      minutes: 59,
    });
    expect(jstDateParts(new Date("2026-12-31T15:00:00Z"))).toMatchObject({
      year: 2027,
      month: 1,
      day: 1,
      hours: 0,
      minutes: 0,
    });
  });

  it("時刻を持たない日付（UTC の 0 時）は、その日付のまま読む", () => {
    expect(jstDateParts(new Date("2025-01-01T00:00:00Z"))).toMatchObject({
      year: 2025,
      month: 1,
      day: 1,
    });
  });
});

describe("currentYearInJst", () => {
  it("日本時間の元日 0 時に新しい年へ切り替わる", () => {
    expect(currentYearInJst(new Date("2026-12-31T14:59:59Z"))).toBe(2026);
    expect(currentYearInJst(new Date("2026-12-31T15:00:00Z"))).toBe(2027);
  });
});

describe("todayInJst", () => {
  it("日本時間の 0〜9 時も当日の日付を返す", () => {
    expect(todayInJst(new Date("2026-03-09T15:30:00Z"))).toBe("2026-03-10");
    expect(todayInJst(new Date("2026-03-10T14:59:59Z"))).toBe("2026-03-10");
  });
});
