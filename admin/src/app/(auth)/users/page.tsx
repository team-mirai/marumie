import "server-only";
import { loadAllUsers } from "@/server/contexts/auth/presentation/loaders/load-all-users";
import { loadUserInvitations } from "@/server/contexts/auth/presentation/loaders/load-user-invitations";
import { registerUserInvitation } from "@/server/contexts/auth/presentation/actions/register-user-invitation";
import { cancelUserInvitation } from "@/server/contexts/auth/presentation/actions/cancel-user-invitation";
import { updateUserRoles } from "@/server/contexts/auth/presentation/actions/update-user-roles";
import { updateUserAssignments } from "@/server/contexts/auth/presentation/actions/update-user-assignments";
import { updateUserPoliticalOrganizationAssignments } from "@/server/contexts/auth/presentation/actions/update-user-political-organization-assignments";
import { loadPoliticalOrganizationsData } from "@/server/contexts/shared/presentation/loaders/load-political-organizations-data";
import { loadPoliticians } from "@/server/contexts/shared/presentation/loaders/load-politicians";
import { inviteUser } from "@/server/contexts/auth/presentation/actions/invite-user";
import { USER_ROLES } from "@/server/contexts/auth/domain/models/user-role";
import UserManagement from "@/client/components/user-management/UserManagement";
import UserInvitations from "@/client/components/user-management/UserInvitations";
import { PageHeader } from "@/client/components/layout/PageHeader";
import { requireRolePage } from "@/server/contexts/auth/presentation/loaders/require-role-page";

export default async function UsersPage() {
  await requireRolePage("admin");
  const [rawUsers, rawInvitations, politicians, politicalOrganizations] = await Promise.all([
    loadAllUsers(),
    loadUserInvitations(),
    loadPoliticians(),
    loadPoliticalOrganizationsData(),
  ]);
  const usersWithoutAuthId = rawUsers.map((u) => ({
    id: u.id,
    email: u.email,
    roles: u.roles,
    assignedPoliticianIds: u.assignedPoliticianIds,
    assignedPoliticalOrganizationIds: u.assignedPoliticalOrganizationIds,
    createdAt: u.createdAt,
  }));
  const invitations = rawInvitations.map((i) => ({
    id: i.id,
    email: i.email,
    roles: i.roles,
    politicianIds: i.politicianIds,
    politicalOrganizationIds: i.politicalOrganizationIds,
    createdAt: i.createdAt,
  }));
  const politicianOptions = politicians.map((p) => ({ id: p.id, name: p.name }));
  const politicalOrganizationOptions = politicalOrganizations.map((o) => ({
    id: o.id,
    name: o.displayName,
  }));

  return (
    <div>
      <PageHeader
        label="Users"
        title="ユーザーと権限"
        description="招待、使える機能（権限）、編集できる議員室・政治団体（担当）"
      />
      <div className="mb-4">
        <UserInvitations
          invitations={invitations}
          availableRoles={USER_ROLES}
          politicians={politicianOptions}
          politicalOrganizations={politicalOrganizationOptions}
          registerInvitationAction={registerUserInvitation}
          cancelInvitationAction={cancelUserInvitation}
        />
      </div>
      <UserManagement
        users={usersWithoutAuthId}
        availableRoles={USER_ROLES}
        politicians={politicianOptions}
        politicalOrganizations={politicalOrganizationOptions}
        updateUserRolesAction={updateUserRoles}
        updateUserAssignmentsAction={updateUserAssignments}
        updateUserPoliticalOrganizationAssignmentsAction={
          updateUserPoliticalOrganizationAssignments
        }
        inviteUserAction={inviteUser}
      />
    </div>
  );
}
