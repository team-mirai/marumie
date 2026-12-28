import {
  findActiveNavHref,
  getVisibleNavSections,
  isNavItemActive,
} from "@/client/components/layout/sidebar-nav";

const organizationTarget = {
  kind: "political-organization" as const,
  key: "org:1",
  name: "サンプル党",
  year: 2025,
  organizationId: "1",
};

type Roles = Parameters<typeof getVisibleNavSections>[0];
const PF_ONLY: Roles = ["political_fund"];
const RF_ONLY: Roles = ["research_fund"];
const BOTH: Roles = ["political_fund", "research_fund"];
const hrefsOf = (sections: ReturnType<typeof getVisibleNavSections>) =>
  sections.flatMap((s) => s.items.map((i) => i.href));

describe("getVisibleNavSections", () => {
  it("「ユーザー情報」ページは廃止したのでどのロールにも出さない", () => {
    for (const roles of [["admin"], PF_ONLY, RF_ONLY] as Roles[]) {
      expect(hrefsOf(getVisibleNavSections(roles, organizationTarget))).not.toContain("/user-info");
    }
  });

  it("admin ロールにはすべての項目（ユーザー管理を含む）を表示する", () => {
    const sections = getVisibleNavSections(["admin"], organizationTarget);
    const hrefs = hrefsOf(sections);

    expect(sections.map((s) => s.title)).toEqual([
      "対象の管理",
      "データ取り込み",
      "報告書",
      "この政治団体の設定",
      "データ同期",
    ]);
    expect(hrefs).toContain("/users");
    expect(hrefs).toHaveLength(16);
  });

  it("対象の管理は政治団体・議員の順に並べる", () => {
    const [first] = getVisibleNavSections(["admin"], organizationTarget);

    expect(first.title).toBe("対象の管理");
    expect(first.items.map((i) => i.href)).toEqual([
      "/political-organizations",
      "/politicians",
      "/users",
    ]);
  });

  it("対象が未選択なら対象の管理とデータ同期だけを出し、データ取り込み・報告書は出さない", () => {
    const sections = getVisibleNavSections(["admin"], null);

    expect(sections.map((s) => s.title)).toEqual(["対象の管理", "データ同期"]);
    expect(hrefsOf(sections)).toEqual([
      "/political-organizations",
      "/politicians",
      "/users",
      "/research-fund-sync-export",
    ]);
  });

  it("political_fund だけのユーザーには議員（調査研究費）とユーザー管理を出さない", () => {
    expect(hrefsOf(getVisibleNavSections(PF_ONLY, null))).toEqual(["/political-organizations"]);

    const hrefs = hrefsOf(getVisibleNavSections(PF_ONLY, organizationTarget));
    expect(hrefs).not.toContain("/politicians");
    expect(hrefs).not.toContain("/users");
    expect(hrefs).toContain("/transactions");
    expect(hrefs).toHaveLength(12);
  });

  it("research_fund だけのユーザーには政治団体と政治資金系の項目を出さない", () => {
    expect(hrefsOf(getVisibleNavSections(RF_ONLY, null))).toEqual(["/politicians"]);
  });

  it("両方のロールを持つユーザーには政治団体と議員の両方を出し、admin 限定の項目は出さない", () => {
    expect(hrefsOf(getVisibleNavSections(BOTH, null))).toEqual([
      "/political-organizations",
      "/politicians",
    ]);
    expect(hrefsOf(getVisibleNavSections(BOTH, organizationTarget))).toHaveLength(13);
  });

  it("ロールを 1 つも持たないユーザーには何も出さない", () => {
    expect(getVisibleNavSections([], null)).toEqual([]);
    expect(getVisibleNavSections([], organizationTarget)).toEqual([]);
  });

  it("同期用エクスポートは admin にだけ出し、非 admin にはセクションごと出さない", () => {
    const titlesFor = (roles: Roles) =>
      getVisibleNavSections(roles, organizationTarget).map((s) => s.title);
    const hrefsFor = (roles: Roles) => hrefsOf(getVisibleNavSections(roles, organizationTarget));

    expect(hrefsFor(["admin"])).toContain("/sync-export");
    expect(hrefsFor(BOTH)).not.toContain("/sync-export");
    expect(hrefsFor([])).not.toContain("/sync-export");
    expect(titlesFor(BOTH)).not.toContain("データ同期");
  });

  it("調研費の同期用エクスポートは、対象の選択に関わらず admin にだけ出す", () => {
    const researchFundTarget = {
      kind: "research-fund" as const,
      key: "book:7",
      name: "議員A",
      year: 2026,
      politicianId: "3",
      bookId: "7",
      draftCount: 0,
    };

    for (const target of [null, organizationTarget, researchFundTarget]) {
      expect(hrefsOf(getVisibleNavSections(["admin"], target))).toContain(
        "/research-fund-sync-export",
      );
      for (const roles of [PF_ONLY, RF_ONLY, BOTH]) {
        const sections = getVisibleNavSections(roles, target);
        expect(hrefsOf(sections)).not.toContain("/research-fund-sync-export");
        expect(sections.map((s) => s.title)).not.toContain("データ同期");
      }
    }
  });

  it("同期用インポートは、有効な環境の admin にだけ出す", () => {
    const hrefsFor = (roles: Roles, environment?: { syncImportEnabled?: boolean }) =>
      hrefsOf(getVisibleNavSections(roles, organizationTarget, environment));

    expect(hrefsFor(["admin"])).not.toContain("/sync-import");
    expect(hrefsFor(["admin"], { syncImportEnabled: false })).not.toContain("/sync-import");
    expect(hrefsFor(["admin"], { syncImportEnabled: true })).toContain("/sync-import");
    expect(hrefsFor(BOTH, { syncImportEnabled: true })).not.toContain("/sync-import");
  });

  it("調研費の同期用インポートは、対象の選択に関わらず有効な環境の admin にだけ出す", () => {
    const researchFundTarget = {
      kind: "research-fund" as const,
      key: "book:7",
      name: "議員A",
      year: 2026,
      politicianId: "3",
      bookId: "7",
      draftCount: 0,
    };

    for (const target of [null, organizationTarget, researchFundTarget]) {
      const hrefsFor = (roles: Roles, environment?: { syncImportEnabled?: boolean }) =>
        hrefsOf(getVisibleNavSections(roles, target, environment));

      expect(hrefsFor(["admin"])).not.toContain("/research-fund-sync-import");
      expect(hrefsFor(["admin"], { syncImportEnabled: false })).not.toContain(
        "/research-fund-sync-import",
      );
      expect(hrefsFor(["admin"], { syncImportEnabled: true })).toContain(
        "/research-fund-sync-import",
      );
      for (const roles of [PF_ONLY, RF_ONLY, BOTH]) {
        expect(hrefsFor(roles, { syncImportEnabled: true })).not.toContain(
          "/research-fund-sync-import",
        );
      }
    }
  });

  it("各項目にハンドオフ対応表どおりのアイコン識別子が設定されている", () => {
    const iconByHref = Object.fromEntries(
      getVisibleNavSections(["admin"], organizationTarget).flatMap((s) =>
        s.items.map((i) => [i.href, i.icon]),
      ),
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
    const sections = getVisibleNavSections(RF_ONLY, target);
    expect(sections.map((s) => s.title)).toEqual(["議員室", "調査研究費", "この議員室の設定"]);
    expect(sections[0].items.map((i) => i.href)).toEqual(["/politicians"]);
    expect(sections[1].items.map((i) => i.label)).toEqual([
      "書類スキャン",
      "仕訳の確認・編集",
      "支払先",
      "支給の登録",
      "公開",
      "議員課提出",
      "支出群と成果",
    ]);
    expect(sections[1].items.every((i) => i.href.startsWith("/politicians/3/books/7/"))).toBe(true);
    expect(sections[1].items.find((i) => i.label === "仕訳の確認・編集")?.badge).toBe(4);
  });
  it("議員室モードでもユーザー管理は admin のみ表示する", () => {
    expect(getVisibleNavSections(["admin"], target)[0].items.map((i) => i.href)).toContain("/users");
    expect(getVisibleNavSections(RF_ONLY, target)[0].items.map((i) => i.href)).not.toContain("/users");
  });
  it("political_fund だけのユーザーには議員室・調査研究費の項目を出さない", () => {
    expect(getVisibleNavSections(PF_ONLY, target)).toEqual([]);
  });
  it("下書きが0件の場合も0を返し、他の帳簿の件数と混ざらない", () => {
    expect(getVisibleNavSections(RF_ONLY, { ...target, bookId: "8", draftCount: 0 })[1].items[1]).toMatchObject({ href: "/politicians/3/books/8/entries", badge: 0 });
  });
  it("帳簿や仕訳画面で議員リンクを二重にアクティブにしない", () => {
    expect(isNavItemActive("/politicians/3/books", "/politicians")).toBe(false);
    expect(isNavItemActive("/politicians/3/edit", "/politicians")).toBe(true);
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
  const settingsOf = (target: Parameters<typeof getVisibleNavSections>[1], title: string) =>
    getVisibleNavSections(["admin"], target)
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
    const noted = getVisibleNavSections(["admin"], organizationTarget)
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
    ["/politicians/4/edit", "/politicians"],
    ["/politicians", "/politicians"],
  ])("議員室で %s を開くと %s が選択中になる", (pathname, expected) => {
    expect(findActiveNavHref(pathname, getVisibleNavSections(["admin"], office))).toBe(expected);
  });

  it.each([
    ["/political-organizations/1", "/political-organizations/1"],
    [
      "/political-organizations/1/report-profile",
      "/political-organizations/1/report-profile?year=2025",
    ],
    ["/political-organizations/2", "/political-organizations"],
    ["/political-organizations", "/political-organizations"],
  ])("政治団体で %s を開くと %s が選択中になる", (pathname, expected) => {
    expect(
      findActiveNavHref(pathname, getVisibleNavSections(["admin"], organizationTarget)),
    ).toBe(expected);
  });

  it("どの項目の画面でもなければ、選択中の項目は無い", () => {
    expect(findActiveNavHref("/", getVisibleNavSections(["admin"], office))).toBeNull();
  });
});
