import {
  adminTargetSearchLabel,
  filterAdminTargetChoiceGroups,
} from "@/client/lib/admin-target-search";
import type { AdminTargetChoice } from "@/server/contexts/shared/domain/models/admin-target-choice";

const choice = (name: string): AdminTargetChoice => ({
  id: name,
  ownerId: name,
  kind: "research-fund",
  name,
  writable: true,
  years: [],
  pick: { type: "select", key: name },
});
const groups = [
  { title: "議員室", choices: [choice("サンプル 太郎"), choice("見本 花子")] },
  { title: "政治団体", choices: [choice("ＡＢＣ後援会")] },
];
const search = (query: string) =>
  filterAdminTargetChoiceGroups(groups, query).flatMap((group) => group.choices.map((c) => c.name));

test("空白や全角・半角の違いを気にせず名前で絞り込み、空になったまとまりは出さない", () => {
  expect(search("サンプル太郎")).toEqual(["サンプル 太郎"]);
  expect(search("abc")).toEqual(["ＡＢＣ後援会"]);
  expect(filterAdminTargetChoiceGroups(groups, "花子").map((g) => g.title)).toEqual(["議員室"]);
});

test("検索語が空なら全部出し、一致しなければ何も出さない", () => {
  expect(search(" ")).toHaveLength(3);
  expect(search("該当なし")).toEqual([]);
});

test("検索欄の案内には、選べる対象の種類だけを出す", () => {
  const office = choice("サンプル 太郎");
  const organization = { ...choice("サンプル党"), kind: "political-organization" as const };
  const labelOf = (choices: AdminTargetChoice[]) =>
    adminTargetSearchLabel([{ title: "担当", choices }]);

  expect(labelOf([organization, office])).toBe("議員室・政治団体を検索");
  expect(labelOf([office])).toBe("議員室を検索");
  expect(labelOf([organization])).toBe("政治団体を検索");
  expect(adminTargetSearchLabel([])).toBe("対象を検索");
});
