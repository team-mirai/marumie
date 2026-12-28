import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import {
  assignedEditorEmails,
  buildAdminTargetChoices,
  findChoiceOf,
  findChoiceWithoutBookAt,
  groupAdminTargetChoices,
} from "@/server/contexts/shared/domain/models/admin-target-choice";
import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";

const org = (organizationId: string, year: number): AdminTarget => ({
  kind: "political-organization",
  key: `org:${organizationId}:${year}`,
  name: `団体${organizationId}`,
  year,
  organizationId,
});
const book = (politicianId: string, bookId: string, year: number): AdminTarget => ({
  kind: "research-fund",
  key: `book:${bookId}`,
  name: `議員${politicianId}`,
  year,
  politicianId,
  bookId,
  draftCount: 0,
});
const targets = [org("1", 2025), org("1", 2026), org("1", 2020), org("2", 2026), book("3", "7", 2026), book("3", "6", 2024), book("4", "9", 2025)];

function build(roles: UserRole[], currentYear: number | null = null) {
  return buildAdminTargetChoices({
    targets,
    politiciansWithoutBook: [{ politicianId: "5", name: "議員5" }],
    currentYear,
    roles,
    assignments: { politicianIds: ["4"], politicalOrganizationIds: ["2"] },
  });
}

function titlesAndNames(roles: UserRole[]) {
  return groupAdminTargetChoices(build(roles), roles).map((group) => [
    group.title,
    group.choices.map((choice) => choice.name),
  ]);
}

describe("buildAdminTargetChoices", () => {
  it("同じ対象は年度の数にかかわらず 1 回だけ出し、年度は新しい順に並べる", () => {
    const choices = build(["admin"]);
    expect(choices.map((choice) => choice.name)).toEqual(["団体1", "団体2", "議員3", "議員4", "議員5"]);
    expect(choices[0].years.map(({ year }) => year)).toEqual([2026, 2025, 2020]);
    expect(choices[2].years).toEqual([
      { year: 2026, key: "book:7" },
      { year: 2024, key: "book:6" },
    ]);
  });

  it("今と同じ年度を選べる対象はその年度、選べない対象は最も新しい年度に切り替わる", () => {
    const picks = build(["admin"], 2025).map((choice) => choice.pick);
    expect(picks.slice(0, 4)).toEqual([
      { type: "select", key: "org:1:2025" },
      { type: "select", key: "org:2:2026" },
      { type: "select", key: "book:7" },
      { type: "select", key: "book:9" },
    ]);
  });

  it("年度帳簿の無い議員室を選ぶと、その議員室の年度帳簿の画面に移る", () => {
    expect(build(["admin"]).at(-1)).toMatchObject({
      years: [],
      pick: { type: "create-book", politicianId: "5", href: "/politicians/5/books" },
    });
  });

  it("年度帳簿のある議員室が帳簿なしの一覧にも入っていたら、帳簿のある方だけを出す", () => {
    const choices = buildAdminTargetChoices({
      targets: [book("3", "7", 2026)],
      politiciansWithoutBook: [{ politicianId: "3", name: "議員3" }],
      currentYear: null,
      roles: ["admin"],
      assignments: { politicianIds: [], politicalOrganizationIds: [] },
    });
    expect(choices.map(({ pick }) => pick)).toEqual([{ type: "select", key: "book:7" }]);
  });
});

describe("groupAdminTargetChoices", () => {
  it("管理者には議員室と政治団体に分けて出す", () => {
    expect(titlesAndNames(["admin"])).toEqual([
      ["議員室（調査研究費）", ["議員3", "議員4", "議員5"]],
      ["政治団体（政治資金）", ["団体1", "団体2"]],
    ]);
  });

  it("管理者以外には担当を先頭に、担当でない対象を閲覧のみとして出す", () => {
    expect(titlesAndNames(["research_fund", "political_fund"])).toEqual([
      ["担当", ["議員4", "団体2"]],
      ["ほかの議員室（閲覧のみ）", ["議員3", "議員5"]],
      ["ほかの政治団体（閲覧のみ）", ["団体1"]],
    ]);
  });

  it("対象の無いまとまりは出さない", () => {
    expect(groupAdminTargetChoices([], ["research_fund"])).toEqual([]);
  });
});

describe("findChoiceOf", () => {
  it("どの年度を選んでいても、その対象の選択肢を返す", () => {
    expect(findChoiceOf(build(["admin"]), targets[5])?.name).toBe("議員3");
    expect(findChoiceOf(build(["admin"]), null)).toBeNull();
  });
});

describe("findChoiceWithoutBookAt", () => {
  const nameAt = (pathname: string) => findChoiceWithoutBookAt(build(["admin"]), pathname)?.name;

  it("年度帳簿の無い議員室の画面を見ているときだけ、その議員室を返す", () => {
    expect(nameAt("/politicians/5/books")).toBe("議員5");
    expect(nameAt("/politicians/5/edit")).toBe("議員5");
    expect(nameAt("/politicians/3/books")).toBeUndefined();
    expect(nameAt("/politicians")).toBeUndefined();
    expect(nameAt("/politicians/new")).toBeUndefined();
    expect(nameAt("/political-organizations/5")).toBeUndefined();
  });
});

describe("assignedEditorEmails", () => {
  const user = (
    email: string,
    roles: UserRole[],
    assignedPoliticianIds: string[] = [],
    assignedPoliticalOrganizationIds: string[] = [],
  ) => ({ email, roles, assignedPoliticianIds, assignedPoliticalOrganizationIds });
  const users = [
    user("office@example.com", ["research_fund"], ["3"]),
    user("organization@example.com", ["political_fund"], [], ["3"]),
    user("role-removed@example.com", ["political_fund"], ["3"]),
    user("other-office@example.com", ["research_fund"], ["4"]),
    user("admin@example.com", ["admin"]),
  ];

  it("担当していて、その種類を編集できる権限もある人だけを出す", () => {
    expect(assignedEditorEmails({ kind: "research-fund", ownerId: "3" }, users)).toEqual([
      "office@example.com",
    ]);
    expect(assignedEditorEmails({ kind: "political-organization", ownerId: "3" }, users)).toEqual([
      "organization@example.com",
    ]);
  });
});
