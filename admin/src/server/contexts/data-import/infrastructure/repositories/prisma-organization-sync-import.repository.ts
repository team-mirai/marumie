import "server-only";

import { type DonorType, Prisma, type PrismaClient, type TransactionType } from "@prisma/client";
import type {
  SyncExportCounterpart,
  SyncExportDonor,
  SyncExportTransaction,
} from "@/server/contexts/shared/domain/models/organization-sync-export";
import {
  collectDistinctCounterpartsAndDonors,
  serializeCounterpartKey,
  serializeDonorKey,
  SyncImportOrganizationNotFoundError,
  type SyncImportCounterpartKey,
  type SyncImportDonorKey,
  toCounterpartKey,
  toDonorKey,
} from "@/server/contexts/data-import/domain/models/organization-sync-import";
import { SyncImportTimeoutError } from "@/server/contexts/shared/domain/models/sync-import-file";
import type {
  IOrganizationSyncImportRepository,
  ReplaceOrganizationSyncDataInput,
  ReplaceOrganizationSyncDataResult,
  SyncImportTargetOrganization,
} from "@/server/contexts/data-import/domain/repositories/organization-sync-import-repository.interface";

type ReadClient = Prisma.TransactionClient | PrismaClient;

// why: PostgreSQL は 1 文のバインド変数が 65535 個までなので、最も列数の多い取引（20 列超）に合わせて小さめに分ける
const INSERT_CHUNK_SIZE = 1000;
const LOOKUP_CHUNK_SIZE = 5000;

// why: Prisma の対話的トランザクションは既定で 5 秒で打ち切られ、団体まるごとの置き換えはその間に終わらない
const REPLACE_TRANSACTION_TIMEOUT_MS = 300_000;
const REPLACE_TRANSACTION_MAX_WAIT_MS = 15_000;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function toDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function resolveId<T>(idByKey: Map<string, T>, key: string, label: string): T {
  const id = idByKey.get(key);
  if (id === undefined) {
    throw new Error(`同期データの取り込み中に ${label} の ID を解決できませんでした`);
  }
  return id;
}

// why: 取り込み元の会計ソフトは transaction_no を年度ごとに振り直すので、番号だけでは別年度の取引と取り違える
function transactionKey(transaction: { financialYear: number; transactionNo: string }): string {
  return `${transaction.financialYear}:${transaction.transactionNo}`;
}

function toTransactionCreateInput(
  transaction: SyncExportTransaction,
  politicalOrganizationId: bigint,
): Prisma.TransactionCreateManyInput {
  return {
    politicalOrganizationId,
    transactionNo: transaction.transactionNo,
    transactionDate: toDateOnly(transaction.transactionDate),
    financialYear: transaction.financialYear,
    transactionType: transaction.transactionType as TransactionType,
    debitAccount: transaction.debitAccount,
    debitSubAccount: transaction.debitSubAccount,
    debitDepartment: transaction.debitDepartment,
    debitPartner: transaction.debitPartner,
    debitTaxCategory: transaction.debitTaxCategory,
    debitAmount: transaction.debitAmount,
    creditAccount: transaction.creditAccount,
    creditSubAccount: transaction.creditSubAccount,
    creditDepartment: transaction.creditDepartment,
    creditPartner: transaction.creditPartner,
    creditTaxCategory: transaction.creditTaxCategory,
    creditAmount: transaction.creditAmount,
    description: transaction.description,
    memo: transaction.memo,
    friendlyCategory: transaction.friendlyCategory,
    categoryKey: transaction.categoryKey,
    label: transaction.label,
    hash: transaction.hash,
    isGrantExpenditure: transaction.isGrantExpenditure,
    createdAt: new Date(transaction.createdAt),
    updatedAt: new Date(transaction.updatedAt),
  };
}

export class PrismaOrganizationSyncImportRepository implements IOrganizationSyncImportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findOrganizationBySlug(slug: string): Promise<SyncImportTargetOrganization | null> {
    const organization = await this.prisma.politicalOrganization.findUnique({
      where: { slug },
      select: { id: true, displayName: true },
    });

    if (!organization) return null;

    return { id: organization.id.toString(), displayName: organization.displayName };
  }

  async countTransactions(politicalOrganizationId: string): Promise<number> {
    return this.prisma.transaction.count({
      where: { politicalOrganizationId: BigInt(politicalOrganizationId) },
    });
  }

  async countBalanceSnapshots(politicalOrganizationId: string): Promise<number> {
    return this.prisma.balanceSnapshot.count({
      where: { politicalOrganizationId: BigInt(politicalOrganizationId) },
    });
  }

  async findExistingCounterpartKeys(
    keys: SyncImportCounterpartKey[],
  ): Promise<SyncImportCounterpartKey[]> {
    const existing = await findCounterpartIdsByKey(this.prisma, keys);
    return keys.filter((key) => existing.has(serializeCounterpartKey(key)));
  }

  async findExistingDonorKeys(keys: SyncImportDonorKey[]): Promise<SyncImportDonorKey[]> {
    const existing = await findDonorIdsByKey(this.prisma, keys);
    return keys.filter((key) => existing.has(serializeDonorKey(key)));
  }

  async replaceOrganizationSyncData(
    input: ReplaceOrganizationSyncDataInput,
  ): Promise<ReplaceOrganizationSyncDataResult> {
    try {
      return await this.replaceInTransaction(input);
    } catch (error) {
      throw toTimeoutErrorIfExpired(error);
    }
  }

  private async replaceInTransaction(
    input: ReplaceOrganizationSyncDataInput,
  ): Promise<ReplaceOrganizationSyncDataResult> {
    const { file } = input;
    const politicalOrganizationId = BigInt(input.politicalOrganizationId);

    return this.prisma.$transaction(
      async (tx) => {
        const organization = await tx.politicalOrganization.findUnique({
          where: { id: politicalOrganizationId },
          select: { id: true },
        });

        if (!organization) {
          throw new SyncImportOrganizationNotFoundError(
            `Political organization not found: ${input.politicalOrganizationId}`,
          );
        }

        const { count: deletedTransactionCount } = await tx.transaction.deleteMany({
          where: { politicalOrganizationId },
        });
        await tx.balanceSnapshot.deleteMany({ where: { politicalOrganizationId } });

        const { counterparts, donors } = collectDistinctCounterpartsAndDonors(file);
        const counterpartResult = await ensureCounterparts(tx, counterparts);
        const donorResult = await ensureDonors(tx, donors);

        for (const transactionChunk of chunk(file.transactions, INSERT_CHUNK_SIZE)) {
          await tx.transaction.createMany({
            data: transactionChunk.map((transaction) =>
              toTransactionCreateInput(transaction, politicalOrganizationId),
            ),
          });
        }

        // why: Prisma の createMany は作った行の ID を返さないので、自然キー (団体, 年度, transaction_no) で引き直す
        const insertedTransactions = await tx.transaction.findMany({
          where: { politicalOrganizationId },
          select: { id: true, financialYear: true, transactionNo: true },
        });
        const transactionIdByKey = new Map(
          insertedTransactions.map((transaction) => [transactionKey(transaction), transaction.id]),
        );

        const counterpartLinks = file.transactions.flatMap((transaction) =>
          transaction.counterpart
            ? [
                {
                  transactionId: resolveId(
                    transactionIdByKey,
                    transactionKey(transaction),
                    `取引 ${transaction.transactionNo}`,
                  ),
                  counterpartId: resolveId(
                    counterpartResult.idByKey,
                    serializeCounterpartKey(toCounterpartKey(transaction.counterpart)),
                    `取引 ${transaction.transactionNo} の取引先`,
                  ),
                },
              ]
            : [],
        );
        for (const linkChunk of chunk(counterpartLinks, INSERT_CHUNK_SIZE)) {
          await tx.transactionCounterpart.createMany({ data: linkChunk });
        }

        const donorLinks = file.transactions.flatMap((transaction) =>
          transaction.donor
            ? [
                {
                  transactionId: resolveId(
                    transactionIdByKey,
                    transactionKey(transaction),
                    `取引 ${transaction.transactionNo}`,
                  ),
                  donorId: resolveId(
                    donorResult.idByKey,
                    serializeDonorKey(toDonorKey(transaction.donor)),
                    `取引 ${transaction.transactionNo} の寄付者`,
                  ),
                },
              ]
            : [],
        );
        for (const linkChunk of chunk(donorLinks, INSERT_CHUNK_SIZE)) {
          await tx.transactionDonor.createMany({ data: linkChunk });
        }

        for (const snapshotChunk of chunk(file.balanceSnapshots, INSERT_CHUNK_SIZE)) {
          await tx.balanceSnapshot.createMany({
            data: snapshotChunk.map((snapshot) => ({
              politicalOrganizationId,
              snapshotDate: toDateOnly(snapshot.snapshotDate),
              balance: snapshot.balance,
              createdAt: new Date(snapshot.createdAt),
              updatedAt: new Date(snapshot.updatedAt),
            })),
          });
        }

        for (const profile of file.organizationReportProfiles) {
          const values = {
            officialName: profile.officialName,
            officialNameKana: profile.officialNameKana,
            officeAddress: profile.officeAddress,
            officeAddressBuilding: profile.officeAddressBuilding,
            details: profile.details as Prisma.InputJsonValue,
            updatedAt: new Date(profile.updatedAt),
          };

          await tx.organizationReportProfile.upsert({
            where: {
              politicalOrganizationId_financialYear: {
                politicalOrganizationId,
                financialYear: profile.financialYear,
              },
            },
            create: {
              politicalOrganizationId,
              financialYear: profile.financialYear,
              createdAt: new Date(profile.createdAt),
              ...values,
            },
            update: values,
          });
        }

        return {
          deletedTransactionCount,
          importedTransactionCount: file.transactions.length,
          createdCounterpartCount: counterpartResult.createdCount,
          createdDonorCount: donorResult.createdCount,
          importedBalanceSnapshotCount: file.balanceSnapshots.length,
          upsertedReportProfileCount: file.organizationReportProfiles.length,
        };
      },
      {
        timeout: REPLACE_TRANSACTION_TIMEOUT_MS,
        maxWait: REPLACE_TRANSACTION_MAX_WAIT_MS,
      },
    );
  }
}

function toTimeoutErrorIfExpired(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2028") {
    return new SyncImportTimeoutError(
      `取り込みが制限時間（${REPLACE_TRANSACTION_TIMEOUT_MS / 1000} 秒）内に終わらなかったため中止しました。変更はすべて取り消されています`,
      { cause: error },
    );
  }
  return error;
}

async function findCounterpartIdsByKey(
  client: ReadClient,
  keys: SyncImportCounterpartKey[],
): Promise<Map<string, bigint>> {
  const idByKey = new Map<string, bigint>();
  const names = [...new Set(keys.map((key) => key.name))];

  for (const nameChunk of chunk(names, LOOKUP_CHUNK_SIZE)) {
    const rows = await client.counterpart.findMany({
      where: { name: { in: nameChunk } },
      select: { id: true, name: true, address: true },
    });
    for (const row of rows) {
      idByKey.set(serializeCounterpartKey({ name: row.name, address: row.address }), row.id);
    }
  }

  return idByKey;
}

async function findDonorIdsByKey(
  client: ReadClient,
  keys: SyncImportDonorKey[],
): Promise<Map<string, bigint>> {
  const idByKey = new Map<string, bigint>();
  const names = [...new Set(keys.map((key) => key.name))];

  for (const nameChunk of chunk(names, LOOKUP_CHUNK_SIZE)) {
    const rows = await client.donor.findMany({
      where: { name: { in: nameChunk } },
      select: { id: true, name: true, address: true, donorType: true },
    });
    for (const row of rows) {
      idByKey.set(
        serializeDonorKey({ donorType: row.donorType, name: row.name, address: row.address }),
        row.id,
      );
    }
  }

  return idByKey;
}

interface EnsureResult {
  idByKey: Map<string, bigint>;
  createdCount: number;
}

async function ensureCounterparts(
  tx: Prisma.TransactionClient,
  counterparts: SyncExportCounterpart[],
): Promise<EnsureResult> {
  const idByKey = await findCounterpartIdsByKey(tx, counterparts.map(toCounterpartKey));
  const missing = counterparts.filter(
    (counterpart) => !idByKey.has(serializeCounterpartKey(toCounterpartKey(counterpart))),
  );

  let createdCount = 0;
  for (const missingChunk of chunk(missing, INSERT_CHUNK_SIZE)) {
    const { count } = await tx.counterpart.createMany({
      data: missingChunk.map((counterpart) => ({
        name: counterpart.name,
        postalCode: counterpart.postalCode,
        address: counterpart.address,
      })),
      skipDuplicates: true,
    });
    createdCount += count;
  }

  if (missing.length > 0) {
    const created = await findCounterpartIdsByKey(tx, missing.map(toCounterpartKey));
    for (const [key, id] of created) idByKey.set(key, id);
  }

  return { idByKey, createdCount };
}

async function ensureDonors(
  tx: Prisma.TransactionClient,
  donors: SyncExportDonor[],
): Promise<EnsureResult> {
  const idByKey = await findDonorIdsByKey(tx, donors.map(toDonorKey));
  const missing = donors.filter((donor) => !idByKey.has(serializeDonorKey(toDonorKey(donor))));

  let createdCount = 0;
  for (const missingChunk of chunk(missing, INSERT_CHUNK_SIZE)) {
    const { count } = await tx.donor.createMany({
      data: missingChunk.map((donor) => ({
        donorType: donor.donorType as DonorType,
        name: donor.name,
        address: donor.address,
        occupation: donor.occupation,
      })),
      skipDuplicates: true,
    });
    createdCount += count;
  }

  if (missing.length > 0) {
    const created = await findDonorIdsByKey(tx, missing.map(toDonorKey));
    for (const [key, id] of created) idByKey.set(key, id);
  }

  return { idByKey, createdCount };
}
