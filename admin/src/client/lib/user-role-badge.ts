import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";

interface UserRoleBadge {
  label: string;
  className: string;
}

const NEUTRAL = "border-subtle-foreground text-muted-foreground bg-secondary";

export function resolveUserRoleBadge(role: UserRole): UserRoleBadge {
  switch (role) {
    case "admin":
      return {
        label: "admin",
        className: "border-primary-active text-primary-active bg-accent",
      };
    case "political_fund":
      return { label: "政治資金", className: NEUTRAL };
    case "research_fund":
      return { label: "調査研究費", className: NEUTRAL };
  }
}
