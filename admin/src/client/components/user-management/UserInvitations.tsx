"use client";
import "client-only";
import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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
import {
  AssignmentCheckboxes,
  type AssignmentOption,
} from "@/client/components/user-management/AssignmentCheckboxes";
import { RoleCheckboxes } from "@/client/components/user-management/RoleCheckboxes";
import { UserRoleBadge } from "@/client/components/user-management/UserRoleBadge";
import { formatDate, toggleUserRole } from "@/client/lib";
import { useUnsavedChanges } from "@/client/lib/unsaved-changes";
import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";

interface InvitationDisplayData {
  id: string;
  email: string;
  roles: UserRole[];
  politicianIds: string[];
  politicalOrganizationIds: string[];
  createdAt: Date;
}

type ActionResult = { ok: true } | { ok: false; error: string };

interface UserInvitationsProps {
  invitations: InvitationDisplayData[];
  availableRoles: readonly UserRole[];
  politicians: readonly AssignmentOption[];
  politicalOrganizations: readonly AssignmentOption[];
  registerInvitationAction: (
    email: string,
    roles: UserRole[],
    politicianIds: string[],
    politicalOrganizationIds: string[],
  ) => Promise<ActionResult>;
  cancelInvitationAction: (invitationId: string) => Promise<ActionResult>;
}

export default function UserInvitations({
  invitations,
  availableRoles,
  politicians,
  politicalOrganizations,
  registerInvitationAction,
  cancelInvitationAction,
}: UserInvitationsProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [politicianIds, setPoliticianIds] = useState<string[]>([]);
  const [politicalOrganizationIds, setPoliticalOrganizationIds] = useState<string[]>([]);
  useUnsavedChanges(
    email !== "" ||
      roles.length > 0 ||
      politicianIds.length > 0 ||
      politicalOrganizationIds.length > 0,
  );
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsRegistering(true);
    setError(null);
    try {
      const result = await registerInvitationAction(
        email.trim(),
        roles,
        politicianIds,
        politicalOrganizationIds,
      );
      if (result.ok) {
        toast.success(`${email.trim()} への招待を登録しました`);
        setEmail("");
        setRoles([]);
        setPoliticianIds([]);
        setPoliticalOrganizationIds([]);
        router.refresh();
      } else {
        setError(result.error);
      }
    } catch (e) {
      console.error("Error registering invitation:", e);
      setError(e instanceof Error ? e.message : "不明なエラー");
    } finally {
      setIsRegistering(false);
    }
  };

  const handleCancel = async (invitation: InvitationDisplayData) => {
    if (!window.confirm(`${invitation.email} への招待を取り消しますか？`)) return;

    setCancelingId(invitation.id);
    try {
      const result = await cancelInvitationAction(invitation.id);
      if (result.ok) {
        toast.success(`${invitation.email} への招待を取り消しました`);
      } else {
        toast.error(`招待の取り消しに失敗しました: ${result.error}`);
      }
      router.refresh();
    } catch (e) {
      console.error("Error canceling invitation:", e);
      toast.error(
        `招待の取り消しに失敗しました: ${e instanceof Error ? e.message : "不明なエラー"}`,
      );
    } finally {
      setCancelingId(null);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <h2 className="mb-1 text-base font-bold text-foreground">ログイン前の招待（予約）</h2>
      <p className="mb-4 text-xs text-muted-foreground">
        招待メールは送りません。このメールアドレスの人が許可ドメインの Google
        アカウントで初めてログインすると、ここで選んだロールと担当（議員・政治団体）が付きます。
      </p>

      <form onSubmit={handleRegister} className="space-y-3">
        <div className="flex flex-wrap gap-3">
          <Input
            type="email"
            aria-label="招待するメールアドレス"
            value={email}
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="メールアドレスを入力"
            disabled={isRegistering}
            className="max-w-md flex-1"
            required
          />
          <Button type="submit" disabled={isRegistering || !email.trim()}>
            {isRegistering ? "登録中..." : "招待を登録"}
          </Button>
        </div>
        <RoleCheckboxes
          idPrefix="reservation-role"
          ariaLabelPrefix="招待（予約）のロール: "
          availableRoles={availableRoles}
          roles={roles}
          disabled={isRegistering}
          onToggle={(role, checked) => {
            setRoles((prev) => toggleUserRole(prev, role, checked));
            setError(null);
          }}
        />
        {politicians.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">担当議員（調査研究費）</p>
            <AssignmentCheckboxes
              idPrefix="reservation-politician"
              ariaLabelPrefix="招待（予約）の担当議員: "
              options={politicians}
              selectedIds={politicianIds}
              disabled={isRegistering}
              onChange={(ids) => {
                setError(null);
                setPoliticianIds(ids);
              }}
            />
          </div>
        )}
        {politicalOrganizations.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">担当政治団体（政治資金）</p>
            <AssignmentCheckboxes
              idPrefix="reservation-political-organization"
              ariaLabelPrefix="招待（予約）の担当政治団体: "
              options={politicalOrganizations}
              selectedIds={politicalOrganizationIds}
              disabled={isRegistering}
              onChange={(ids) => {
                setError(null);
                setPoliticalOrganizationIds(ids);
              }}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            招待を登録できませんでした: {error}
          </p>
        )}
      </form>

      <h3 className="mt-6 mb-2 text-sm font-bold text-foreground">未使用の招待</h3>
      {invitations.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">未使用の招待はありません</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>メール</TableHead>
              <TableHead>ロール</TableHead>
              <TableHead>担当議員（調査研究費）</TableHead>
              <TableHead>担当政治団体（政治資金）</TableHead>
              <TableHead>登録日</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {invitations.map((invitation) => {
              return (
                <TableRow key={invitation.id}>
                  <TableCell className="font-latin text-[13px] text-foreground">
                    {invitation.email}
                  </TableCell>
                  <TableCell>
                    {invitation.roles.length === 0 ? (
                      <span className="text-xs text-muted-foreground">なし</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {invitation.roles.map((role) => (
                          <UserRoleBadge key={role} role={role} />
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <AssignedNames assignedIds={invitation.politicianIds} options={politicians} />
                  </TableCell>
                  <TableCell>
                    <AssignedNames
                      assignedIds={invitation.politicalOrganizationIds}
                      options={politicalOrganizations}
                    />
                  </TableCell>
                  <TableCell className="font-latin text-[13px] text-muted-foreground">
                    {formatDate(invitation.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      aria-label={`${invitation.email} への招待を取り消す`}
                      onClick={() => handleCancel(invitation)}
                      disabled={cancelingId !== null}
                    >
                      {cancelingId === invitation.id ? "取り消し中..." : "取り消す"}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
