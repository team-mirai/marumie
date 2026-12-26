import type { SignInProvider } from "@/server/contexts/auth/domain/models/auth-session";
import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";

export interface UserInvitation {
  id: string;
  email: string;
  roles: UserRole[];
  politicianIds: string[];
  politicalOrganizationIds: string[];
  createdAt: Date;
}

type UserInvitationConflict = "USER_ALREADY_EXISTS" | "INVITATION_ALREADY_EXISTS";

export namespace UserInvitationModel {
  export function findConflict(state: {
    hasUser: boolean;
    hasPendingInvitation: boolean;
  }): UserInvitationConflict | null {
    if (state.hasUser) return "USER_ALREADY_EXISTS";
    if (state.hasPendingInvitation) return "INVITATION_ALREADY_EXISTS";
    return null;
  }

  // why: Supabase の招待メールは確認済みのユーザーには送れないので、invite のログインは第三者が先に登録したアカウントではない。
  // 一方、メール確認が無効な環境では他人のメールアドレスでパスワード登録でき、そのアカウントにもリセットのリンクは届く
  export function canAcceptOnFirstLogin(
    signInProvider: SignInProvider,
    googleDomainVerified: boolean,
  ): boolean {
    if (signInProvider === "invite") return true;
    return signInProvider === "google" && googleDomainVerified;
  }
}
