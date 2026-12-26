import { UpdateUserPoliticalOrganizationAssignmentsUsecase } from "@/server/contexts/auth/application/usecases/update-user-political-organization-assignments-usecase";
import type { AuthProvider } from "@/server/contexts/auth/domain/providers/auth-provider.interface";
import type {
  User,
  UserRepository,
} from "@/server/contexts/shared/domain/repositories/user-repository.interface";
import {
  createMockSupabaseUser,
  createMockUser,
  createMockAuthProvider,
  createMockUserRepository,
} from "../../test-helpers";

describe("UpdateUserPoliticalOrganizationAssignmentsUsecase", () => {
  let mockAuthProvider: jest.Mocked<AuthProvider>;
  let mockUserRepository: jest.Mocked<UserRepository>;
  let usecase: UpdateUserPoliticalOrganizationAssignmentsUsecase;

  const targetUser = createMockUser({
    id: "target-user-id",
    authId: "target-auth-id",
    email: "target@example.com",
    roles: ["political_fund"],
  });

  beforeEach(() => {
    mockAuthProvider = createMockAuthProvider();
    mockUserRepository = createMockUserRepository();
    usecase = new UpdateUserPoliticalOrganizationAssignmentsUsecase(mockAuthProvider, mockUserRepository);
  });

  const signInAs = (roles: User["roles"]) => {
    mockAuthProvider.getUser.mockResolvedValue(createMockSupabaseUser());
    mockUserRepository.findByAuthId.mockResolvedValue(createMockUser({ roles }));
  };

  it("admin は他のユーザーの担当の政治団体を付け替えられる（重複を除き昇順に正規化して保存する）", async () => {
    signInAs(["admin"]);
    mockUserRepository.findById.mockResolvedValue(targetUser);
    mockUserRepository.replaceAssignedPoliticalOrganizations.mockResolvedValue(["1", "3"]);

    await expect(usecase.execute("target-user-id", ["3", "1", "3"])).resolves.toEqual(["1", "3"]);
    expect(mockUserRepository.replaceAssignedPoliticalOrganizations).toHaveBeenCalledWith("target-user-id", [
      "1",
      "3",
    ]);
  });

  it("担当をすべて外せる", async () => {
    signInAs(["admin"]);
    mockUserRepository.findById.mockResolvedValue(targetUser);
    mockUserRepository.replaceAssignedPoliticalOrganizations.mockResolvedValue([]);

    await expect(usecase.execute("target-user-id", [])).resolves.toEqual([]);
    expect(mockUserRepository.replaceAssignedPoliticalOrganizations).toHaveBeenCalledWith("target-user-id", []);
  });

  it("未認証の場合はエラーを投げる", async () => {
    mockAuthProvider.getUser.mockResolvedValue(null);

    await expect(usecase.execute("target-user-id", ["1"])).rejects.toMatchObject({
      name: "AuthError",
      code: "AUTH_FAILED",
    });
    expect(mockUserRepository.replaceAssignedPoliticalOrganizations).not.toHaveBeenCalled();
  });

  it("admin 以外は担当を付け替えられない（political_fund のユーザーが自分に担当を付けることもできない）", async () => {
    signInAs(["political_fund"]);

    await expect(usecase.execute("user-id", ["1"])).rejects.toMatchObject({
      name: "AuthError",
      code: "INSUFFICIENT_PERMISSION",
    });
    expect(mockUserRepository.replaceAssignedPoliticalOrganizations).not.toHaveBeenCalled();
  });

  it("政治団体の ID として不正な値が含まれる場合は INVALID_ASSIGNMENT で拒否する", async () => {
    signInAs(["admin"]);

    await expect(usecase.execute("target-user-id", ["1", "abc"])).rejects.toMatchObject({
      name: "AuthError",
      code: "INVALID_ASSIGNMENT",
      userMessage: "政治団体の ID が不正です: abc",
    });
    expect(mockUserRepository.replaceAssignedPoliticalOrganizations).not.toHaveBeenCalled();
  });

  it("対象ユーザーが存在しない場合はエラーを投げる", async () => {
    signInAs(["admin"]);
    mockUserRepository.findById.mockResolvedValue(null);

    await expect(usecase.execute("non-existent-id", ["1"])).rejects.toMatchObject({
      name: "AuthError",
      code: "USER_NOT_FOUND",
      userMessage: "ユーザーが見つかりません",
    });
  });

  it("保存に失敗した場合（存在しない政治団体など）は AuthError にラップせずそのまま投げる", async () => {
    signInAs(["admin"]);
    mockUserRepository.findById.mockResolvedValue(targetUser);
    const error = new Error("FK violation");
    mockUserRepository.replaceAssignedPoliticalOrganizations.mockRejectedValue(error);
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(usecase.execute("target-user-id", ["999"])).rejects.toBe(error);
  });
});
