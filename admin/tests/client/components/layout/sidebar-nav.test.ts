import {
  findActiveNavHref,
  getGlobalAdminNavSections,
  getLedgerNavSections,
  isNavItemActive,
} from "@/client/components/layout/sidebar-nav";

const organizationTarget = {
  kind: "political-organization" as const,
  key: "org:1",
  name: "サンプル党",
  year: 2025,
  organizationId: "1",
};

type Roles = Parameters<typeof getLedgerNavSections>[0];
const PF_ONLY: Roles = ["political_fund"];
const RF_ONLY: Roles = ["research_fund"];
const BOTH: Roles = ["political_fund", "research_fund"];
const hrefsOf = (sections: ReturnType<typeof getLedgerNavSections>) =>
  sections.flatMap((s) => s.items.map((i) => i.href));

const researchFundTarget = {
  kind: "research-fund" as const,
  key: "book:7",
  name: "議員A",
  year: 2026,
  politicianId: "3",
  bookId: "7",
  draftCount: 0,
};
const GLOBAL_ADMIN_HREFS = [
  "/politicians",
  "/political-organizations",
  "/users",
  "/sync-export",
  "/research-fund-sync-export",
  "/public-receipt-regeneration",
];

describe("getGlobalAdminNavSections", () => {
  it("対象・人・データに分けて、管理者の項目を並べる", () => {
    expect(
      getGlobalAdminNavSections(["admin"]).map(({ title, items }) => [
        title,
        items.map(({ label, href }) => [label, href]),
      ]),
    ).toEqual([
      [
        "対象",
        [
          ["議員室", "/politicians"],
          ["政治団体", "/political-organizations"],
        ],
      ],
      ["人", [["ユーザーと権限", "/users"]]],
      [
        "データ",
        [
          ["同期用エクスポート", "/sync-export"],
          ["調研費の同期用エクスポート", "/research-fund-sync-export"],
          ["公開領収書の作り直し", "/public-receipt-regeneration"],
        ],
      ],
    ]);
  });

  it("同期用インポートは、有効な環境でだけ出す", () => {
    const hrefsFor = (environment?: { syncImportEnabled?: boolean }) =>
      hrefsOf(getGlobalAdminNavSections(["admin"], environment));

    expect(hrefsFor()).toEqual(GLOBAL_ADMIN_HREFS);
    expect(hrefsFor({ syncImportEnabled: false })).toEqual(GLOBAL_ADMIN_HREFS);
    expect(hrefsFor({ syncImportEnabled: true })).toEqual([
      "/politicians",
      "/political-organizations",
      "/users",
      "/sync-export",
      "/research-fund-sync-export",
      "/sync-import",
      "/research-fund-sync-import",
      "/public-receipt-regeneration",
    ]);
  });

  it.each([[PF_ONLY], [RF_ONLY], [BOTH], [[] as Roles]])(
    "管理者以外（%j）には何も出さない",
    (roles) => {
      expect(getGlobalAdminNavSections(roles, { syncImportEnabled: true })).toEqual([]);
    },
  );

  it.each(["/politicians", "/politicians/new"])("%s では議員室が選択中になる", (pathname) => {
    expect(findActiveNavHref(pathname, getGlobalAdminNavSections(["admin"]))).toBe("/politicians");
  });
});

describe("getLedgerNavSections", () => {
  it("どの権限・対象でも、全体の管理の項目を帳簿のメニューに出さない", () => {
    for (const roles of [["admin"], PF_ONLY, RF_ONLY, BOTH] as Roles[])
      for (const target of [null, organizationTarget, researchFundTarget]) {
        const hrefs = hrefsOf(getLedgerNavSections(roles, target));
        for (const href of GLOBAL_ADMIN_HREFS) expect(hrefs).not.toContain(href);
      }
  });

  it("対象が未選択なら何も出さない", () => {
    expect(getLedgerNavSections(["admin"], null)).toEqual([]);
    expect(getLedgerNavSections(BOTH, null)).toEqual([]);
  });

  it.each([[["admin"] as Roles], [PF_ONLY], [BOTH]])(
    "政治団体を選ぶと、政治資金を使える %j に同じ項目を出す",
    (roles) => {
      const sections = getLedgerNavSections(roles, organizationTarget);
      expect(sections.map((s) => s.title)).toEqual([
        "データ取り込み",
        "報告書",
        "この政治団体の設定",
      ]);
      expect(hrefsOf(sections)).toHaveLength(11);
    },
  );

  it("使えない種類の対象では、ロールの無いユーザーと同じく何も出さない", () => {
    expect(getLedgerNavSections(RF_ONLY, organizationTarget)).toEqual([]);
    expect(getLedgerNavSections([], organizationTarget)).toEqual([]);
  });

  it("各項目にハンドオフ対応表どおりのアイコン識別子が設定されている", () => {
    const iconByHref = Object.fromEntries(
      [
        ...getGlobalAdminNavSections(["admin"]),
        ...getLedgerNavSections(["admin"], organizationTarget),
      ].flatMap((s) => s.items.map((i) => [i.href, i.icon])),
    );

    expect(iconByHref).toEqual({
      "/politicians": "user",
      "/political-organizations": "bank",
      "/users": "users",
      "/transactions": "list-bullets",
      "/bulk-delete-transactions": "trash",
      "/upload-csv": "upload-simple",
      "/balance-snapshots": "coins",
      "/counterparts": "address-book",
      "/assign/counterparts": "link",
      "/donors": "hand-heart",
      "/assign/donors": "link-simple",
      "/export-report": "export",
      "/political-organizations/1": "identification-card",
      "/political-organizations/1/report-profile?year=2025": "file-text",
      "/sync-export": "database",
      "/research-fund-sync-export": "database",
      "/public-receipt-regeneration": "arrows-clockwise",
    });
  });
});

describe("isNavItemActive", () => {
  it("完全一致でアクティブになる", () => {
    expect(isNavItemActive("/transactions", "/transactions")).toBe(true);
  });

  it("配下の詳細画面でも親項目がアクティブになる", () => {
    expect(isNavItemActive("/political-organizations/123/edit", "/political-organizations")).toBe(
      true,
    );
  });

  it("前方が同じだけの別パスはアクティブにならない", () => {
    expect(isNavItemActive("/users-archive", "/users")).toBe(false);
  });

  it("/assign 配下の項目は親のマスタ項目をアクティブにしない", () => {
    expect(isNavItemActive("/assign/counterparts", "/counterparts")).toBe(false);
    expect(isNavItemActive("/assign/counterparts", "/assign/counterparts")).toBe(true);
  });

  it("ルート（/）は完全一致のみでアクティブになる", () => {
    expect(isNavItemActive("/", "/")).toBe(true);
    expect(isNavItemActive("/transactions", "/")).toBe(false);
  });
});

describe("議員室モード", () => {
  const target = { kind: "research-fund" as const, key: "book:7", name: "議員A", year: 2026, politicianId: "3", bookId: "7", draftCount: 4 };
  it("選択した議員・帳簿のリンクと下書き件数を使う", () => {
    const sections = getLedgerNavSections(RF_ONLY, target);
    expect(sections.map((s) => s.title)).toEqual(["調査研究費", "この議員室の設定"]);
    expect(sections[0].items.map((i) => i.label)).toEqual([
      "書類スキャン",
      "仕訳の確認・編集",
      "支払先",
      "支給の登録",
      "公開",
      "議員課提出",
      "支出群と成果",
    ]);
    expect(sections[0].items.every((i) => i.href.startsWith("/politicians/3/books/7/"))).toBe(true);
    expect(sections[0].items.find((i) => i.label === "仕訳の確認・編集")?.badge).toBe(4);
  });
  it("political_fund だけのユーザーには議員室・調査研究費の項目を出さない", () => {
    expect(getLedgerNavSections(PF_ONLY, target)).toEqual([]);
  });
  it("下書きが0件の場合も0を返し、他の帳簿の件数と混ざらない", () => {
    expect(getLedgerNavSections(RF_ONLY, { ...target, bookId: "8", draftCount: 0 })[0].items[1]).toMatchObject({ href: "/politicians/3/books/8/entries", badge: 0 });
  });
  it("帳簿や仕訳画面で議員リンクを二重にアクティブにしない", () => {
    expect(isNavItemActive("/politicians/3/books", "/politicians")).toBe(false);
    expect(isNavItemActive("/politicians/3/edit", "/politicians")).toBe(false);
    expect(isNavItemActive("/politicians/3/books/7/entries", "/politicians/3/books")).toBe(false);
    expect(isNavItemActive("/politicians/3/books/7/entries", "/politicians/3/books/7/entries")).toBe(true);
  });
});

describe("選んだ対象の設定", () => {
  const office = {
    kind: "research-fund" as const,
    key: "book:7",
    name: "議員A",
    year: 2026,
    politicianId: "3",
    bookId: "7",
    draftCount: 0,
  };
  const settingsOf = (target: Parameters<typeof getLedgerNavSections>[1], title: string) =>
    getLedgerNavSections(["admin"], target)
      .find((section) => section.title === title)
      ?.items.map(({ label, href }) => [label, href]);

  it("議員室では、選んでいる議員室のプロフィール・年度帳簿・読み取りプロンプトを出す", () => {
    expect(settingsOf(office, "この議員室の設定")).toEqual([
      ["プロフィール", "/politicians/3/edit"],
      ["年度帳簿", "/politicians/3/books"],
      ["読み取りプロンプト", "/politicians/3/books/7/prompts"],
    ]);
  });

  it("政治団体では、選んでいる団体の団体情報と、選んでいる年度の報告書プロフィールを出す", () => {
    expect(settingsOf(organizationTarget, "この政治団体の設定")).toEqual([
      ["団体情報", "/political-organizations/1"],
      ["報告書プロフィール", "/political-organizations/1/report-profile?year=2025"],
    ]);
  });

  it("年度帳簿の無い議員室では、設定のプロフィールと年度帳簿だけを出し、調査研究費は出さない", () => {
    const target = { kind: "politician-without-book" as const, politicianId: "5" };
    expect(settingsOf(target, "この議員室の設定")).toEqual([
      ["プロフィール", "/politicians/5/edit"],
      ["年度帳簿", "/politicians/5/books"],
    ]);
    expect(settingsOf(target, "調査研究費")).toBeUndefined();
  });

  it("取引先マスタと寄付者マスタにだけ、全団体共通の印を付ける", () => {
    const noted = getLedgerNavSections(["admin"], organizationTarget)
      .flatMap(({ items }) => items)
      .filter(({ note }) => note !== undefined);
    expect(noted.map(({ label, note }) => [label, note])).toEqual([
      ["取引先マスタ", "全団体共通"],
      ["寄付者マスタ", "全団体共通"],
    ]);
  });

  it.each([
    ["/politicians/3/edit", "/politicians/3/edit"],
    ["/politicians/3/books", "/politicians/3/books"],
    ["/politicians/3/books/7/prompts", "/politicians/3/books/7/prompts"],
  ])("議員室で %s を開くと %s が選択中になる", (pathname, expected) => {
    expect(findActiveNavHref(pathname, getLedgerNavSections(["admin"], office))).toBe(expected);
  });

  it.each([
    ["/political-organizations/1", "/political-organizations/1"],
    [
      "/political-organizations/1/report-profile",
      "/political-organizations/1/report-profile?year=2025",
    ],
  ])("政治団体で %s を開くと %s が選択中になる", (pathname, expected) => {
    expect(
      findActiveNavHref(pathname, getLedgerNavSections(["admin"], organizationTarget)),
    ).toBe(expected);
  });

  it("どの項目の画面でもなければ、選択中の項目は無い", () => {
    expect(findActiveNavHref("/", getLedgerNavSections(["admin"], office))).toBeNull();
    expect(
      findActiveNavHref("/politicians/4/edit", getLedgerNavSections(["admin"], office)),
    ).toBeNull();
  });
});
