import { USER_ROLES, type UserRole } from "@/server/contexts/auth/domain/models/user-role";

export function toggleUserRole(
  roles: readonly UserRole[],
  role: UserRole,
  checked: boolean,
): UserRole[] {
  const next = new Set(roles);
  if (checked) next.add(role);
  else next.delete(role);
  return USER_ROLES.filter((r) => next.has(r));
}
