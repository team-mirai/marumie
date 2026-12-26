import { buildReportProfileYearOptions } from "@/client/lib/report-profile-year-options";

describe("buildReportProfileYearOptions", () => {
  it("報告年が範囲内なら今年から過去10年を降順で返す", () => {
    expect(buildReportProfileYearOptions(2026, 2024)).toEqual([
      2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017,
    ]);
  });

  it("報告年が11年以上前なら末尾に足す", () => {
    expect(buildReportProfileYearOptions(2026, 2010)).toEqual([
      2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2010,
    ]);
  });

  it("報告年が来年以降なら先頭に足す", () => {
    expect(buildReportProfileYearOptions(2026, 2028)).toEqual([
      2028, 2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017,
    ]);
  });
});
