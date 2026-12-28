import type { AdminTarget } from "@/server/contexts/shared/domain/models/admin-target";
import { type UserRole, UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";

export type NavIconName =
  | "user"
  | "bank"
  | "users"
  | "list-bullets"
  | "trash"
  | "upload-simple"
  | "coins"
  | "address-book"
  | "link"
  | "hand-heart"
  | "link-simple"
  | "export"
  | "download-simple"
  | "database"
  | "identification-card"
  | "calendar-blank"
  | "chat-text"
  | "file-text";

type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  role: UserRole;
  syncImportOnly?: boolean;
  badge?: number;
  note?: string;
};

type NavSection = {
  title: string;
  items: NavItem[];
};

type NavTarget = AdminTarget | { kind: "politician-without-book"; politicianId: string };

const SHARED_BY_ALL_ORGANIZATIONS = "全団体共通";

const TARGET_MANAGEMENT_SECTION: NavSection = {
  title: "対象の管理",
  items: [
    { href: "/political-organizations", label: "政治団体", icon: "bank", role: "political_fund" },
    { href: "/politicians", label: "議員", icon: "user", role: "research_fund" },
    { href: "/users", label: "ユーザー管理", icon: "users", role: "admin" },
  ],
};

const RESEARCH_FUND_SYNC_EXPORT_ITEM: NavItem = {
  href: "/research-fund-sync-export",
  label: "調研費の同期用エクスポート",
  icon: "database",
  role: "admin",
};

const RESEARCH_FUND_SYNC_IMPORT_ITEM: NavItem = {
  href: "/research-fund-sync-import",
  label: "調研費の同期用インポート",
  icon: "database",
  role: "admin",
  syncImportOnly: true,
};

const RESEARCH_FUND_SYNC_SECTION: NavSection = {
  title: "データ同期",
  items: [RESEARCH_FUND_SYNC_EXPORT_ITEM, RESEARCH_FUND_SYNC_IMPORT_ITEM],
};

const POLITICIAN_MANAGEMENT_SECTION: NavSection = {
  title: "議員室",
  items: [
    { href: "/politicians", label: "議員", icon: "user", role: "research_fund" },
    { href: "/users", label: "ユーザー管理", icon: "users", role: "admin" },
  ],
};

const ORGANIZATION_SECTIONS: NavSection[] = [
  {
    title: "データ取り込み",
    items: [
      { href: "/transactions", label: "取引一覧", icon: "list-bullets", role: "political_fund" },
      {
        href: "/bulk-delete-transactions",
        label: "取引一括削除",
        icon: "trash",
        role: "political_fund",
      },
      {
        href: "/upload-csv",
        label: "CSVアップロード",
        icon: "upload-simple",
        role: "political_fund",
      },
      { href: "/balance-snapshots", label: "残高登録", icon: "coins", role: "political_fund" },
    ],
  },
  {
    title: "報告書",
    items: [
      {
        href: "/counterparts",
        label: "取引先マスタ",
        icon: "address-book",
        role: "political_fund",
        note: SHARED_BY_ALL_ORGANIZATIONS,
      },
      { href: "/assign/counterparts", label: "取引先紐付け", icon: "link", role: "political_fund" },
      {
        href: "/donors",
        label: "寄付者マスタ",
        icon: "hand-heart",
        role: "political_fund",
        note: SHARED_BY_ALL_ORGANIZATIONS,
      },
      {
        href: "/assign/donors",
        label: "寄付者紐付け",
        icon: "link-simple",
        role: "political_fund",
      },
      {
        href: "/export-report",
        label: "報告書エクスポート",
        icon: "export",
        role: "political_fund",
      },
    ],
  },
];

const ORGANIZATION_SYNC_SECTION: NavSection = {
  title: "データ同期",
  items: [
    { href: "/sync-export", label: "同期用エクスポート", icon: "database", role: "admin" },
    RESEARCH_FUND_SYNC_EXPORT_ITEM,
    {
      href: "/sync-import",
      label: "同期用インポート",
      icon: "database",
      role: "admin",
      syncImportOnly: true,
    },
    RESEARCH_FUND_SYNC_IMPORT_ITEM,
  ],
};

function politicianSettingsSection(politicianId: string, bookId: string | null): NavSection {
  const base = `/politicians/${politicianId}`;
  const items: NavItem[] = [
    {
      href: `${base}/edit`,
      label: "プロフィール",
      icon: "identification-card",
      role: "research_fund",
    },
    { href: `${base}/books`, label: "年度帳簿", icon: "calendar-blank", role: "research_fund" },
  ];
  if (bookId !== null)
    items.push({
      href: `${base}/books/${bookId}/prompts`,
      label: "読み取りプロンプト",
      icon: "chat-text",
      role: "research_fund",
    });
  return { title: "この議員室の設定", items };
}

function organizationSettingsSection(organizationId: string, year: number): NavSection {
  const base = `/political-organizations/${organizationId}`;
  return {
    title: "この政治団体の設定",
    items: [
      { href: base, label: "団体情報", icon: "identification-card", role: "political_fund" },
      {
        href: `${base}/report-profile?year=${year}`,
        label: "報告書プロフィール",
        icon: "file-text",
        role: "political_fund",
      },
    ],
  };
}

type NavEnvironment = {
  syncImportEnabled?: boolean;
};

function researchFundSection(target: Extract<AdminTarget, { kind: "research-fund" }>): NavSection {
  const base = `/politicians/${target.politicianId}/books`;
  return {
    title: "調査研究費",
    items: [
      {
        href: `${base}/${target.bookId}/scan`,
        label: "書類スキャン",
        icon: "upload-simple",
        role: "research_fund",
      },
      {
        href: `${base}/${target.bookId}/entries`,
        label: "仕訳の確認・編集",
        icon: "list-bullets",
        role: "research_fund",
        badge: target.draftCount,
      },
      {
        href: `${base}/${target.bookId}/payees`,
        label: "支払先",
        icon: "address-book",
        role: "research_fund",
      },
      {
        href: `${base}/${target.bookId}/grants`,
        label: "支給の登録",
        icon: "coins",
        role: "research_fund",
      },
      {
        href: `${base}/${target.bookId}/publish`,
        label: "公開",
        icon: "export",
        role: "research_fund",
      },
      {
        href: `${base}/${target.bookId}/submission`,
        label: "議員課提出",
        icon: "download-simple",
        role: "research_fund",
      },
      {
        href: `${base}/${target.bookId}/expenditure-groups`,
        label: "支出群と成果",
        icon: "hand-heart",
        role: "research_fund",
      },
    ],
  };
}

function navSectionsOf(target: NavTarget | null): NavSection[] {
  switch (target?.kind) {
    case "research-fund":
      return [
        POLITICIAN_MANAGEMENT_SECTION,
        researchFundSection(target),
        politicianSettingsSection(target.politicianId, target.bookId),
        RESEARCH_FUND_SYNC_SECTION,
      ];
    case "politician-without-book":
      return [
        POLITICIAN_MANAGEMENT_SECTION,
        politicianSettingsSection(target.politicianId, null),
        RESEARCH_FUND_SYNC_SECTION,
      ];
    case "political-organization":
      return [
        TARGET_MANAGEMENT_SECTION,
        ...ORGANIZATION_SECTIONS,
        organizationSettingsSection(target.organizationId, target.year),
        ORGANIZATION_SYNC_SECTION,
      ];
    default:
      return [TARGET_MANAGEMENT_SECTION, RESEARCH_FUND_SYNC_SECTION];
  }
}

export function getVisibleNavSections(
  userRoles: readonly UserRole[],
  target: NavTarget | null = null,
  environment: NavEnvironment = {},
): NavSection[] {
  return navSectionsOf(target)
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) =>
          UserRoleModel.canUse(userRoles, [item.role]) &&
          (!item.syncImportOnly || environment.syncImportEnabled === true),
      ),
    }))
    .filter((section) => section.items.length > 0);
}

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/politicians")
    return (
      pathname === href ||
      pathname === `${href}/new` ||
      /^\/politicians\/[^/]+\/edit$/.test(pathname)
    );
  if (/^\/politicians\/[^/]+\/books$/.test(href)) return pathname === href;
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findActiveNavHref(
  pathname: string,
  sections: readonly NavSection[],
): string | null {
  const pathOf = (href: string) => href.split("?")[0];
  return sections
    .flatMap(({ items }) => items.map(({ href }) => href))
    .filter((href) => isNavItemActive(pathname, pathOf(href)))
    .reduce<string | null>(
      (closest, href) =>
        closest === null || pathOf(href).length > pathOf(closest).length ? href : closest,
      null,
    );
}
