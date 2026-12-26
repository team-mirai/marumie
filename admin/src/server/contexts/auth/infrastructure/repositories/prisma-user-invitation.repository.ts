import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { UserRole } from "@/server/contexts/auth/domain/models/user-role";
import { EmailAddressModel } from "@/server/contexts/auth/domain/models/email-address";
import type { UserInvitation } from "@/server/contexts/auth/domain/models/user-invitation";
import type { UserInvitationRepository } from "@/server/contexts/auth/domain/repositories/user-invitation-repository.interface";
import type { User } from "@/server/contexts/shared/domain/repositories/user-repository.interface";

const invitationInclude = {
  politicians: { select: { politicianId: true }, orderBy: { politicianId: "asc" } },
  politicalOrganizations: {
    select: { politicalOrganizationId: true },
    orderBy: { politicalOrganizationId: "asc" },
  },
} satisfies Prisma.UserInvitationInclude;

type InvitationRow = Prisma.UserInvitationGetPayload<{ include: typeof invitationInclude }>;

function toDomain(row: InvitationRow): UserInvitation {
  return {
    id: row.id,
    email: row.email,
    roles: row.roles,
    politicianIds: row.politicians.map((p) => String(p.politicianId)),
    politicalOrganizationIds: row.politicalOrganizations.map((o) =>
      String(o.politicalOrganizationId),
    ),
    createdAt: row.createdAt,
  };
}

export class PrismaUserInvitationRepository implements UserInvitationRepository {
  constructor(private prisma: PrismaClient) {}

  async findAll(): Promise<UserInvitation[]> {
    const rows = await this.prisma.userInvitation.findMany({
      include: invitationInclude,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toDomain);
  }

  async findByEmail(email: string): Promise<UserInvitation | null> {
    const row = await this.prisma.userInvitation.findUnique({
      where: { email },
      include: invitationInclude,
    });
    return row ? toDomain(row) : null;
  }

  async create(data: {
    email: string;
    roles: UserRole[];
    politicianIds: string[];
    politicalOrganizationIds: string[];
    createdById: string;
  }): Promise<UserInvitation | null> {
    try {
      const row = await this.prisma.userInvitation.create({
        data: {
          email: data.email,
          roles: data.roles,
          createdById: data.createdById,
          politicians: {
            create: data.politicianIds.map((id) => ({ politicianId: BigInt(id) })),
          },
          politicalOrganizations: {
            create: data.politicalOrganizationIds.map((id) => ({
              politicalOrganizationId: BigInt(id),
            })),
          },
        },
        include: invitationInclude,
      });
      return toDomain(row);
    } catch (e) {
      // why: P2002 は Prisma の一意制約違反。同じメールアドレスの招待が同時に登録された
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return null;
      throw e;
    }
  }

  async delete(id: string): Promise<boolean> {
    const { count } = await this.prisma.userInvitation.deleteMany({ where: { id } });
    return count > 0;
  }

  async createUserAcceptingInvitation(data: { authId: string; email: string }): Promise<User> {
    const invitationEmail = EmailAddressModel.normalize(data.email);
    return await this.prisma.$transaction(async (tx) => {
      const invitation = invitationEmail
        ? await tx.userInvitation.findUnique({
            where: { email: invitationEmail },
            include: invitationInclude,
          })
        : null;
      const accepted =
        invitation &&
        (await tx.userInvitation.deleteMany({ where: { id: invitation.id } })).count > 0
          ? invitation
          : null;

      const user = await tx.user.create({
        data: { authId: data.authId, email: data.email, roles: accepted?.roles ?? [] },
      });
      if (accepted && accepted.politicians.length > 0) {
        await tx.userPoliticianAssignment.createMany({
          data: accepted.politicians.map((p) => ({
            userId: user.id,
            politicianId: p.politicianId,
          })),
        });
      }
      if (accepted && accepted.politicalOrganizations.length > 0) {
        await tx.userPoliticalOrganizationAssignment.createMany({
          data: accepted.politicalOrganizations.map((o) => ({
            userId: user.id,
            politicalOrganizationId: o.politicalOrganizationId,
          })),
        });
      }
      return user;
    });
  }
}
