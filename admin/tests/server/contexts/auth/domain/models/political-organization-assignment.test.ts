import { PoliticalOrganizationAssignmentModel } from "@/server/contexts/auth/domain/models/political-organization-assignment";

describe("PoliticalOrganizationAssignmentModel.normalize", () => {
  it("重複を除き、政治団体の ID の昇順に並べる", () => {
    expect(PoliticalOrganizationAssignmentModel.normalize(["10", "2", "10", "1"])).toEqual(["1", "2", "10"]);
  });

  it("空の指定（担当をすべて外す）を受け付ける", () => {
    expect(PoliticalOrganizationAssignmentModel.normalize([])).toEqual([]);
  });

  it("DB の BIGINT の上限までの ID を受け付ける", () => {
    expect(PoliticalOrganizationAssignmentModel.normalize(["9223372036854775807"])).toEqual(["9223372036854775807"]);
  });

  it.each(["0", "-1", "abc", "1.5", "", "01", "9223372036854775808", "12345678901234567890"])(
    "政治団体の ID として不正な値 %p を拒否する",
    (id) => {
      expect(() => PoliticalOrganizationAssignmentModel.normalize(["1", id])).toThrow("政治団体の ID が不正です");
    },
  );
});
