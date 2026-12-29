"use client";
import "client-only";

import { TargetSelector } from "@/client/components/layout/TargetSelector";
import { useAdminTarget } from "@/client/components/layout/AdminTargetProvider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type UserRole, UserRoleModel } from "@/server/contexts/auth/domain/models/user-role";
import { ledgerScreenToReturnTo } from "@/server/contexts/shared/domain/models/admin-target-destination";
import {
  isGlobalAdminScreen,
  POLITICIAN_LIST_SCREEN,
} from "@/server/contexts/shared/domain/models/global-admin-screen";
import type { Icon } from "@phosphor-icons/react";
import {
  AddressBook,
  ArrowLeft,
  ArrowsClockwise,
  Bank,
  CalendarBlank,
  CaretDoubleLeft,
  CaretDoubleRight,
  ChatText,
  Coins,
  Database,
  DownloadSimple,
  Export,
  FileText,
  GearSix,
  HandHeart,
  IdentificationCard,
  Link as LinkIcon,
  LinkSimple,
  ListBullets,
  SignOut,
  Trash,
  UploadSimple,
  User,
  UserCircle,
  Users,
} from "@phosphor-icons/react/dist/ssr";
import { Button, Tooltip, TooltipContent, TooltipTrigger } from "@/client/components/ui";
import { BrandWordmark } from "@/client/components/layout/BrandWordmark";
import { UserRoleBadge } from "@/client/components/user-management/UserRoleBadge";
import { cn } from "@/client/lib/index";
import { useLastLedgerScreen } from "@/client/lib/last-ledger-screen";
import {
  findActiveNavHref,
  getGlobalAdminNavSections,
  getLedgerNavSections,
  type NavIconName,
} from "@/client/components/layout/sidebar-nav";

const NAV_ICONS: Record<NavIconName, Icon> = {
  user: User,
  bank: Bank,
  users: Users,
  "list-bullets": ListBullets,
  trash: Trash,
  "upload-simple": UploadSimple,
  coins: Coins,
  "address-book": AddressBook,
  link: LinkIcon,
  "hand-heart": HandHeart,
  "link-simple": LinkSimple,
  export: Export,
  "download-simple": DownloadSimple,
  database: Database,
  "identification-card": IdentificationCard,
  "calendar-blank": CalendarBlank,
  "chat-text": ChatText,
  "file-text": FileText,
  "arrows-clockwise": ArrowsClockwise,
};

const NAV_LINK_CLASS_NAME =
  "flex items-center gap-2.5 whitespace-nowrap rounded-full text-[13px] font-medium text-sidebar-foreground no-underline outline-none transition-colors duration-150 ease-out hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

type SidebarProps = {
  logoutAction: (formData: FormData) => Promise<void>;
  userRoles: UserRole[];
  userEmail: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

function CollapsibleTooltip({
  label,
  collapsed,
  children,
}: {
  label: string;
  collapsed: boolean;
  children: React.ReactElement;
}) {
  if (!collapsed) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function ModeLink({
  href,
  label,
  icon: ModeIcon,
  collapsed,
  className,
}: {
  href: string;
  label: string;
  icon: Icon;
  collapsed: boolean;
  className?: string;
}) {
  return (
    <CollapsibleTooltip label={label} collapsed={collapsed}>
      <Link
        href={href}
        className={cn(
          NAV_LINK_CLASS_NAME,
          collapsed ? "justify-center px-0 py-[9px]" : "px-3.5 py-2",
          className,
        )}
      >
        <ModeIcon size={16} className="shrink-0" aria-hidden="true" />
        <span className={cn(collapsed && "sr-only")}>{label}</span>
      </Link>
    </CollapsibleTooltip>
  );
}

export default function Sidebar({
  logoutAction,
  userRoles,
  userEmail,
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  const pathname = usePathname();
  const { choiceGroups, currentChoice, currentTarget, syncKey } = useAdminTarget();
  const isAdmin = UserRoleModel.isAdmin(userRoles);
  const inGlobalAdmin = isAdmin && isGlobalAdminScreen(pathname);
  const ledgerScreen = ledgerScreenToReturnTo({
    lastScreen: useLastLedgerScreen(`${syncKey}:last-ledger-screen`),
    choices: choiceGroups.flatMap(({ choices }) => choices),
    currentTarget,
  });
  const politicianWithoutBook =
    currentChoice?.pick.type === "create-book"
      ? { kind: "politician-without-book" as const, politicianId: currentChoice.pick.politicianId }
      : null;
  const navSections = inGlobalAdmin
    ? getGlobalAdminNavSections(userRoles)
    : getLedgerNavSections(userRoles, currentTarget ?? politicianWithoutBook);
  const activeHref = findActiveNavHref(pathname, navSections);
  const ToggleIcon = collapsed ? CaretDoubleRight : CaretDoubleLeft;
  const toggleLabel = collapsed ? "サイドバーを開く" : "サイドバーを折りたたむ";

  return (
    <aside
      data-collapsed={collapsed}
      className="sticky top-0 flex h-screen flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-3.5 pt-5 pb-4"
    >
      <div
        className={cn(
          "flex shrink-0 items-center gap-2 px-1.5 pb-4",
          collapsed ? "justify-center" : "justify-between",
        )}
      >
        {!collapsed && <BrandWordmark />}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          title={toggleLabel}
          className="inline-flex size-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent p-0 text-disabled-foreground transition-colors duration-150 ease-out outline-none hover:bg-secondary hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ToggleIcon size={13} aria-hidden="true" />
        </button>
      </div>

      {inGlobalAdmin ? (
        <div className="mb-5 shrink-0 space-y-2">
          {ledgerScreen && (
            <ModeLink
              href={ledgerScreen}
              label="帳簿に戻る"
              icon={ArrowLeft}
              collapsed={collapsed}
              className={cn(!collapsed && "gap-2 px-3 text-xs font-bold text-primary-active")}
            />
          )}
          {!collapsed && (
            <p className="flex items-center gap-2 px-3 text-[15px] font-bold">
              <GearSix size={18} className="shrink-0" aria-hidden="true" />
              全体の管理
            </p>
          )}
        </div>
      ) : (
        <TargetSelector collapsed={collapsed} />
      )}

      <nav
        aria-label="メインナビゲーション"
        className="relative -m-1 flex min-h-24 flex-1 flex-col gap-5 overflow-y-auto p-1"
      >
        {navSections.map((section) => (
          <section key={section.title} aria-label={section.title}>
            {!collapsed && (
              <div className="mx-3 mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground">
                {section.title}
              </div>
            )}
            <div className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const ItemIcon = NAV_ICONS[item.icon];
                const active = item.href === activeHref;
                return (
                  <CollapsibleTooltip
                    key={item.href}
                    label={item.note ? `${item.label}（${item.note}）` : item.label}
                    collapsed={collapsed}
                  >
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        NAV_LINK_CLASS_NAME,
                        collapsed ? "justify-center px-0 py-[9px]" : "px-3.5 py-2",
                        active && "bg-sidebar-accent font-bold text-sidebar-accent-foreground",
                      )}
                    >
                      <ItemIcon size={16} className="shrink-0" aria-hidden="true" />
                      <span className={cn(collapsed ? "sr-only" : "min-w-0 truncate")}>
                        {item.label}
                      </span>
                      {item.note && (
                        <span
                          className={cn(
                            "ml-auto shrink-0 rounded-full border border-subtle-foreground px-1.5 text-[10px] leading-4 font-normal text-muted-foreground",
                            collapsed && "sr-only",
                          )}
                        >
                          {item.note}
                        </span>
                      )}
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={cn(
                            "ml-auto rounded-full bg-destructive px-1.5 py-0.5 font-latin text-[10px] font-bold text-white",
                            collapsed && "sr-only",
                          )}
                        >
                          <span className="sr-only">下書き</span>
                          {item.badge}
                          <span className="sr-only">件</span>
                        </span>
                      )}
                    </Link>
                  </CollapsibleTooltip>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="mt-4 flex shrink-0 flex-col gap-2 border-t border-sidebar-border pt-3">
        {isAdmin && !inGlobalAdmin && (
          <ModeLink
            href={POLITICIAN_LIST_SCREEN}
            label="全体の管理"
            icon={GearSix}
            collapsed={collapsed}
            className="text-foreground"
          />
        )}
        {collapsed ? (
          <>
            <div className="flex items-center justify-center" title={userEmail}>
              <UserCircle size={20} className="shrink-0 text-primary-active" aria-hidden="true" />
              <span className="sr-only">{userEmail}</span>
            </div>
            <form action={logoutAction}>
              <CollapsibleTooltip label="ログアウト" collapsed>
                <Button type="submit" variant="secondary" className="w-full px-0">
                  <SignOut size={16} aria-hidden="true" />
                  <span className="sr-only">ログアウト</span>
                </Button>
              </CollapsibleTooltip>
            </form>
          </>
        ) : (
          <div className="flex items-center gap-2 pl-2.5">
            <UserCircle size={20} className="shrink-0 text-primary-active" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate font-latin text-xs text-muted-foreground" title={userEmail}>
                {userEmail}
              </p>
              {userRoles.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {userRoles.map((role) => (
                    <UserRoleBadge key={role} role={role} />
                  ))}
                </div>
              )}
            </div>
            <form action={logoutAction} className="shrink-0">
              <Button
                type="submit"
                variant="ghost"
                size="icon-sm"
                aria-label="ログアウト"
                title="ログアウト"
                className="text-muted-foreground hover:bg-secondary hover:text-muted-foreground"
              >
                <SignOut size={16} aria-hidden="true" />
              </Button>
            </form>
          </div>
        )}
      </div>
    </aside>
  );
}
