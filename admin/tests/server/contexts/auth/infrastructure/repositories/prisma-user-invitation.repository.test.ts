import type { PrismaClient } from "@prisma/client";
import { PrismaUserInvitationRepository } from "@/server/contexts/auth/infrastructure/repositories/prisma-user-invitation.repository";

function setup() {
  const tx = {
    userInvitation: {
      create: jest.fn(),
      findUnique: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    user: { create: jest.fn().mockResolvedValue({ id: "user-1" }) },
    userPoliticianAssignment: { createMany: jest.fn() },
    userPoliticalOrganizationAssignment: { createMany: jest.fn() },
  };
  const client = { ...tx, $transaction: jest.fn(async (run: (t: typeof tx) => unknown) => run(tx)) };
  return { tx, repository: new PrismaUserInvitationRepository(client as unknown as PrismaClient) };
}

const row = {
  id: "invitation-1",
  email: "staff@example.com",
  roles: ["political_fund"],
  createdAt: new Date("2026-12-01"),
  politicians: [{ politicianId: BigInt(1) }],
  politicalOrganizations: [
    { politicalOrganizationId: BigInt(2) },
    { politicalOrganizationId: BigInt(5) },
  ],
};

test("招待に担当の議員と政治団体を付けて登録する", async () => {
  const { tx, repository } = setup();
  tx.userInvitation.create.mockResolvedValue(row);

  await expect(
    repository.create({
      email: "staff@example.com",
      roles: ["political_fund"],
      politicianIds: ["1"],
      politicalOrganizationIds: ["2", "5"],
      createdById: "admin-1",
    }),
  ).resolves.toMatchObject({ politicianIds: ["1"], politicalOrganizationIds: ["2", "5"] });
  expect(tx.userInvitation.create.mock.calls[0][0].data.politicalOrganizations).toEqual({
    create: [{ politicalOrganizationId: BigInt(2) }, { politicalOrganizationId: BigInt(5) }],
  });
});

describe("初回ログインでの招待の引き継ぎ", () => {
  const login = { authId: "auth-1", email: "Staff@example.com" };

  test("招待のロールと担当の政治団体を、作ったユーザーに付けて招待を消す", async () => {
    const { tx, repository } = setup();
    tx.userInvitation.findUnique.mockResolvedValue(row);

    await repository.createUserAcceptingInvitation(login);

    expect(tx.userInvitation.deleteMany).toHaveBeenCalledWith({ where: { id: "invitation-1" } });
    expect(tx.user.create).toHaveBeenCalledWith({
      data: { ...login, roles: ["political_fund"] },
    });
    expect(tx.userPoliticalOrganizationAssignment.createMany).toHaveBeenCalledWith({
      data: [
        { userId: "user-1", politicalOrganizationId: BigInt(2) },
        { userId: "user-1", politicalOrganizationId: BigInt(5) },
      ],
    });
  });

  test("招待が無い・同時に使われた場合は、ロールも担当も付けない", async () => {
    for (const [found, count] of [
      [null, 0],
      [row, 0],
    ] as const) {
      const { tx, repository } = setup();
      tx.userInvitation.findUnique.mockResolvedValue(found);
      tx.userInvitation.deleteMany.mockResolvedValue({ count });

      await repository.createUserAcceptingInvitation(login);

      expect(tx.user.create).toHaveBeenCalledWith({ data: { ...login, roles: [] } });
      expect(tx.userPoliticalOrganizationAssignment.createMany).not.toHaveBeenCalled();
    }
  });
});
