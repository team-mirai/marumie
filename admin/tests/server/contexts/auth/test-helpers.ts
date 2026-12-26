import type { AuthProvider } from "@/server/contexts/auth/domain/providers/auth-provider.interface";
import type { AdminAuthProvider } from "@/server/contexts/auth/domain/providers/admin-auth-provider.interface";
import type {
  UserRepository,
  User,
} from "@/server/contexts/shared/domain/repositories/user-repository.interface";
import type { SupabaseAuthUser } from "@/server/contexts/auth/domain/models/supabase-auth-user";
import type { AuthSession } from "@/server/contexts/auth/domain/models/auth-session";
import type { UserInvitationRepository } from "@/server/contexts/auth/domain/repositories/user-invitation-repository.interface";

export const createMockSupabaseUser = (
  overrides: Partial<SupabaseAuthUser> = {}
): SupabaseAuthUser => ({
  id: "auth-user-id",
  email: "test@example.com",
  emailConfirmedAt: "2024-01-01T00:00:00Z",
  lastSignInAt: "2024-01-01T00:00:00Z",
  ...overrides,
});

export const createMockSession = (
  overrides: Partial<AuthSession> = {}
): AuthSession => ({
  accessToken: "access-token",
  refreshToken: "refresh-token",
  user: createMockSupabaseUser(),
  signInProvider: null,
  ...overrides,
});

export const createMockUser = (overrides: Partial<User> = {}): User => ({
  id: "user-id",
  authId: "auth-user-id",
  email: "test@example.com",
  roles: [],
  createdAt: new Date("2024-01-01"),
  updatedAt: new Date("2024-01-01"),
  ...overrides,
});

export const createMockAuthProvider = (): jest.Mocked<AuthProvider> => ({
  signInWithPassword: jest.fn(),
  signOut: jest.fn(),
  getUser: jest.fn(),
  updateUser: jest.fn(),
  setSession: jest.fn(),
  exchangeCodeForSession: jest.fn(),
  signInWithOAuth: jest.fn(),
  resetPasswordForEmail: jest.fn(),
});

export const createMockAdminAuthProvider =
  (): jest.Mocked<AdminAuthProvider> => ({
    inviteUserByEmail: jest.fn(),
  });

export const createMockUserRepository = (): jest.Mocked<UserRepository> => ({
  create: jest.fn(),
  findById: jest.fn(),
  findByAuthId: jest.fn(),
  findByEmail: jest.fn(),
  findAll: jest.fn(),
  updateRoles: jest.fn(),
  delete: jest.fn(),
  findAssignedPoliticianIds: jest.fn(),
  findAllAssignedPoliticianIds: jest.fn(),
  replaceAssignedPoliticians: jest.fn(),
  findAssignedPoliticalOrganizationIds: jest.fn(),
  findAllAssignedPoliticalOrganizationIds: jest.fn(),
  replaceAssignedPoliticalOrganizations: jest.fn(),
});

export const createMockUserInvitationRepository =
  (): jest.Mocked<UserInvitationRepository> => ({
    findAll: jest.fn(),
    findByEmail: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    createUserAcceptingInvitation: jest.fn(),
  });
