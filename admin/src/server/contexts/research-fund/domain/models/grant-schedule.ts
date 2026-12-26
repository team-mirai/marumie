import {
  isCalendarDate,
  isCalendarMonth,
} from "@/server/contexts/research-fund/domain/models/calendar-date";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export const MONTHLY_GRANT_AMOUNT = 1_000_000;

export interface RegisteredGrant {
  month: string;
  amount: number;
}

export interface GrantSchedule {
  termStart: string;
  financialYear: number;
  referenceDate: string;
  registeredGrants: readonly RegisteredGrant[];
}

export interface ScheduledGrant {
  month: string;
  amount: number;
  prorated: boolean;
  status: "registered" | "available" | "upcoming";
}

export const GrantSchedule = {
  generate(input: GrantSchedule): ResearchFundResult<readonly ScheduledGrant[]> {
    for (const path of ["termStart", "referenceDate"] as const) {
      if (!isCalendarDate(input[path], { allowYearZero: false })) {
        return invalidResearchFundResult(
          path,
          RF_ERROR_CODES.INVALID_DATE,
          "日付は実在する日をYYYY-MM-DD形式で指定してください",
        );
      }
    }
    if (
      !Number.isInteger(input.financialYear) ||
      input.financialYear < 1 ||
      input.financialYear > 9999
    ) {
      return invalidResearchFundResult(
        "financialYear",
        RF_ERROR_CODES.INVALID_DATE,
        "年度は1から9999までの整数で指定してください",
      );
    }
    for (const [index, grant] of input.registeredGrants.entries()) {
      if (!isCalendarMonth(grant.month, { allowYearZero: false })) {
        return invalidResearchFundResult(
          `registeredGrants.${index}.month`,
          RF_ERROR_CODES.INVALID_DATE,
          "登録済みの月は実在する年月をYYYY-MM形式で指定してください",
        );
      }
    }

    const registeredAmounts = new Map(
      input.registeredGrants.map((grant) => [grant.month, grant.amount]),
    );
    const termMonth = input.termStart.slice(0, 7);
    const currentMonth = input.referenceDate.slice(0, 7);
    const grants: ScheduledGrant[] = [];
    for (let monthNumber = 1; monthNumber <= 12; monthNumber++) {
      const month = `${String(input.financialYear).padStart(4, "0")}-${String(monthNumber).padStart(2, "0")}`;
      if (month < termMonth) continue;

      const monthEnd = new Date(`${month}-01T00:00:00.000Z`);
      monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
      const daysInMonth = monthEnd.getUTCDate();
      const eligibleDays =
        month === termMonth ? daysInMonth - Number(input.termStart.slice(8, 10)) + 1 : daysInMonth;
      // why: 当選日を在職日数に含めることと 1 円未満の切り捨ては、設計のハンドオフに規定が無く実装時に置いた前提（#1378）。法令の解釈は確認できていない
      const automaticAmount = Math.floor((MONTHLY_GRANT_AMOUNT * eligibleDays) / daysInMonth);
      const available = month <= currentMonth && input.referenceDate >= input.termStart;
      const registeredAmount = registeredAmounts.get(month);
      grants.push({
        month,
        amount: registeredAmount ?? automaticAmount,
        prorated: eligibleDays < daysInMonth,
        status:
          registeredAmount !== undefined ? "registered" : available ? "available" : "upcoming",
      });
    }
    return { status: "valid", value: grants };
  },

  registrable(
    grants: readonly ScheduledGrant[],
    month: string,
  ): ResearchFundResult<ScheduledGrant> {
    const grant = grants.find((candidate) => candidate.month === month);
    if (!grant)
      return invalidResearchFundResult(
        "month",
        RF_ERROR_CODES.INVALID_DATE,
        "この年度に支給のない月です",
      );
    if (grant.status === "registered")
      return invalidResearchFundResult(
        "month",
        RF_ERROR_CODES.INVALID_STATUS_TRANSITION,
        "この月の支給はすでに登録されています",
      );
    if (grant.status === "upcoming")
      return invalidResearchFundResult(
        "month",
        RF_ERROR_CODES.INVALID_STATUS_TRANSITION,
        "支給日が到来していません",
      );
    return { status: "valid", value: grant };
  },
};
