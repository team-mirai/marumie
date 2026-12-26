"use client";
import "client-only";
import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui";
import { AssignedNames } from "@/client/components/user-management/AssignedNames";
import type { AssignmentOption } from "@/client/components/user-management/AssignmentCheckboxes";
import { AssignmentDialog } from "@/client/components/user-management/AssignmentDialog";
import { RoleCheckboxes } from "@/client/components/user-management/RoleCheckboxes";
import { UserRoleBadge } from "@/client/components/user-management/UserRoleBadge";
import { formatDate, toggleUserRole } from "@/client/lib";
import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";
import type { User } from "@/server/contexts/shared/domain/repositories/user-repository.interface";

interface UserDisplayData {
  id: string;
  email: string;
  roles: UserRole[];
  assignedPoliticianIds: string[];
  assignedPoliticalOrganizationIds: string[];
  createdAt: Date;
}

type AssignmentTarget = "politician" | "political-organization";

interface UserManagementProps {
  users: UserDisplayData[];
  availableRoles: readonly UserRole[];
  politicians: readonly AssignmentOption[];
  politicalOrganizations: readonly AssignmentOption[];
  updateUserRolesAction: (
    userId: string,
    roles: UserRole[],
  ) => Promise<{ ok: true; user: User } | { ok: false; error: string }>;
  updateUserAssignmentsAction: (
    userId: string,
    politicianIds: string[],
  ) => Promise<{ ok: true; assignedPoliticianIds: string[] } | { ok: false; error: string }>;
  updateUserPoliticalOrganizationAssignmentsAction: (
    userId: string,
    politicalOrganizationIds: string[],
  ) => Promise<
    { ok: true; assignedPoliticalOrganizationIds: string[] } | { ok: false; error: string }
  >;
  inviteUserAction: (email: string, roles: UserRole[]) => Promise<{ ok: boolean; error?: string }>;
}

export default function UserManagement({
  users: initialUsers,
  availableRoles,
  politicians,
  politicalOrganizations,
  updateUserRolesAction,
  updateUserAssignmentsAction,
  updateUserPoliticalOrganizationAssignmentsAction,
  inviteUserAction,
}: UserManagementProps) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [isLoading, setIsLoading] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoles, setInviteRoles] = useState<UserRole[]>([]);
  const [isInviting, setIsInviting] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<{
    user: UserDisplayData;
    target: AssignmentTarget;
  } | null>(null);

  const handleRolesChange = async (userId: string, newRoles: UserRole[]) => {
    setIsLoading(true);

    try {
      const result = await updateUserRolesAction(userId, newRoles);
      if (result.ok) {
        setUsers((prev) =>
          prev.map((user) =>
            user.id === userId
              ? {
                  ...user,
                  id: result.user.id,
                  email: result.user.email,
                  roles: result.user.roles,
                  createdAt: result.user.createdAt,
                }
              : user,
          ),
        );
      } else {
        alert(`ロールの更新に失敗しました: ${result.error}`);
      }
    } catch (error) {
      console.error("Error updating roles:", error);
      alert(
        `ロールの更新に失敗しました: ${error instanceof Error ? error.message : "不明なエラー"}`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleAssignmentSave = async (
    { user, target }: { user: UserDisplayData; target: AssignmentTarget },
    assignedIds: string[],
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    const result =
      target === "politician"
        ? await updateUserAssignmentsAction(user.id, assignedIds)
        : await updateUserPoliticalOrganizationAssignmentsAction(user.id, assignedIds);
    if (!result.ok) return result;
    const { ok: _, ...assigned } = result;
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, ...assigned } : u)));
    return { ok: true };
  };

  const handleInviteUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    setIsInviting(true);

    try {
      const result = await inviteUserAction(inviteEmail.trim(), inviteRoles);
      if (result.ok) {
        alert(`${inviteEmail}に招待を送信しました`);
        setInviteEmail("");
        setInviteRoles([]);
        router.refresh();
      } else {
        alert(`招待の送信に失敗しました: ${result.error}`);
      }
    } catch (error) {
      console.error("Error sending invitation:", error);
      alert(`招待の送信に失敗しました: ${error instanceof Error ? error.message : "不明なエラー"}`);
    } finally {
      setIsInviting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-6">
        <h2 className="mb-4 text-base font-bold text-foreground">新規ユーザー招待</h2>
        <form onSubmit={handleInviteUser} className="space-y-3">
          <div className="flex flex-wrap gap-3">
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setInviteEmail(e.target.value)}
              placeholder="メールアドレスを入力"
              disabled={isInviting}
              className="max-w-md flex-1"
              required
            />
            <Button type="submit" disabled={isInviting || !inviteEmail.trim()}>
              {isInviting ? "送信中..." : "招待を送信"}
            </Button>
          </div>
          <RoleCheckboxes
            idPrefix="invite-role"
            ariaLabelPrefix="招待するユーザーのロール: "
            availableRoles={availableRoles}
            roles={inviteRoles}
            disabled={isInviting}
            onToggle={(role, checked) =>
              setInviteRoles((prev) => toggleUserRole(prev, role, checked))
            }
          />
          <p className="text-xs text-muted-foreground">
            ロールを選ばずに招待すると、管理者がロールを付けるまでどの機能も使えません。
          </p>
        </form>
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>メール</TableHead>
              <TableHead>ロール</TableHead>
              <TableHead>作成日</TableHead>
              <TableHead>ロールの変更</TableHead>
              <TableHead>担当議員（調査研究費）</TableHead>
              <TableHead>担当政治団体（政治資金）</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="font-latin text-[13px] text-foreground">
                  {user.email}
                </TableCell>
                <TableCell>
                  {user.roles.length === 0 ? (
                    <span className="text-xs text-muted-foreground">なし</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {user.roles.map((role) => (
                        <UserRoleBadge key={role} role={role} />
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell className="font-latin text-[13px] text-muted-foreground">
                  {formatDate(user.createdAt)}
                </TableCell>
                <TableCell>
                  <RoleCheckboxes
                    idPrefix={`user-${user.id}-role`}
                    ariaLabelPrefix={`${user.email} のロール: `}
                    availableRoles={availableRoles}
                    roles={user.roles}
                    disabled={isLoading}
                    onToggle={(role, checked) =>
                      handleRolesChange(user.id, toggleUserRole(user.roles, role, checked))
                    }
                  />
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <AssignedNames assignedIds={user.assignedPoliticianIds} options={politicians} />
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      aria-label={`${user.email} の担当議員を変更`}
                      onClick={() => setEditingAssignment({ user, target: "politician" })}
                      disabled={isLoading}
                    >
                      変更
                    </Button>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <AssignedNames
                      assignedIds={user.assignedPoliticalOrganizationIds}
                      options={politicalOrganizations}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      aria-label={`${user.email} の担当政治団体を変更`}
                      onClick={() =>
                        setEditingAssignment({ user, target: "political-organization" })
                      }
                      disabled={isLoading}
                    >
                      変更
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {users.length === 0 && (
          <div className="py-8 text-center text-sm text-muted-foreground">
            ユーザーが見つかりません
          </div>
        )}
      </div>

      {editingAssignment && (
        <AssignmentDialog
          email={editingAssignment.user.email}
          {...(editingAssignment.target === "politician"
            ? {
                targetName: "議員",
                options: politicians,
                assignedIds: editingAssignment.user.assignedPoliticianIds,
              }
            : {
                targetName: "政治団体",
                options: politicalOrganizations,
                assignedIds: editingAssignment.user.assignedPoliticalOrganizationIds,
              })}
          onSave={(assignedIds) => handleAssignmentSave(editingAssignment, assignedIds)}
          onClose={() => setEditingAssignment(null)}
        />
      )}
    </div>
  );
}
