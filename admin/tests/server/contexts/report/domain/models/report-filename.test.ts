import { buildReportFilename } from "@/server/contexts/report/domain/models/report-filename";

describe("buildReportFilename", () => {
  it("年度・スラッグ・出力日時から report_{年度}_{スラッグ}_{YYYYMMDD_HHMM}.xml を組み立てる", () => {
    const filename = buildReportFilename(2025, "team-mirai", new Date("2026-10-06T05:30:00Z"));

    expect(filename).toBe("report_2025_team-mirai_20261006_1430.xml");
  });

  it("スラッグが無いときは unknown を使う", () => {
    const filename = buildReportFilename(2025, null, new Date("2026-10-06T05:30:00Z"));

    expect(filename).toBe("report_2025_unknown_20261006_1430.xml");
  });

  it("1 桁の月・日・時・分を 0 埋めする", () => {
    const filename = buildReportFilename(2024, "org", new Date("2025-01-01T18:04:00Z"));

    expect(filename).toBe("report_2024_org_20250102_0304.xml");
  });

  it("出力日時は日本時間で書く（UTC では前年の大晦日でも、日本時間の元日の日時になる）", () => {
    const filename = buildReportFilename(2026, "org", new Date("2026-12-31T23:30:00Z"));

    expect(filename).toBe("report_2026_org_20270101_0830.xml");
  });
});
