import { GET } from "@/app/api/export-report/route";
import { XmlExportUsecase } from "@/server/contexts/report/application/usecases/xml-export-usecase";
import { ReportAmountLimitError } from "@/server/contexts/report/domain/errors/report-amount-limit-error";
import { ValidationErrorCode } from "@/server/contexts/report/domain/types/validation";

jest.mock("@/server/contexts/shared/infrastructure/prisma", () => ({ prisma: {} }));
jest.mock("@/server/contexts/auth/presentation/loaders/require-role-response", () => ({
  requireRoleResponse: jest.fn().mockResolvedValue(null),
}));

describe("GET /api/export-report", () => {
  const request = () =>
    new Request("http://localhost/api/export-report?politicalOrganizationId=1&financialYear=2025");

  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("金額が様式の上限を超えるときは、理由を 422 で返す", async () => {
    const message = "収入総額が様式の上限（12桁）を超えています";
    jest.spyOn(XmlExportUsecase.prototype, "execute").mockRejectedValue(
      new ReportAmountLimitError([
        {
          path: "summary.syunyuSgk",
          code: ValidationErrorCode.INVALID_VALUE,
          message,
          severity: "error",
        },
      ]),
    );

    const response = await GET(request());

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: message });
  });

  it("想定外の例外は、詳細を隠して 500 で返す", async () => {
    jest
      .spyOn(XmlExportUsecase.prototype, "execute")
      .mockRejectedValue(new Error("connection refused: db.internal"));

    const response = await GET(request());

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Failed to generate XML" });
  });
});
