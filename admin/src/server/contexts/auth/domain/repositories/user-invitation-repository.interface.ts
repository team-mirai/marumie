import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";
import type { UserInvitation } from "@/server/contexts/auth/domain/models/user-invitation";
import type { User } from "@/server/contexts/shared/domain/repositories/user-repository.interface";

export interface UserInvitationRepository {
  findAll(): Promise<UserInvitation[]>;
  findByEmail(email: string): Promise<UserInvitation | null>;
  create(data: {
    email: string;
    roles: UserRole[];
    politicianIds: string[];
    politicalOrganizationIds: string[];
    createdById: string;
  }): Promise<UserInvitation | null>;
  delete(id: string): Promise<boolean>;
  createUserAcceptingInvitation(data: { authId: string; email: string }): Promise<User>;
}
