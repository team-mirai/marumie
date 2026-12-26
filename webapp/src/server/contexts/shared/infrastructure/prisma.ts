import "server-only";

import { type Prisma, PrismaClient } from "@prisma/client";

// why: サーバーレス環境ではクライアントごとにコネクションプールが分かれて接続上限に当たりやすいので、全コンテキストで 1 つを共有する
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// why: Prisma のクエリログは実行 SQL を標準出力に出すので、本番では公開ページのアクセスごとにログが溢れる
const logLevels: Prisma.LogLevel[] = process.env.NODE_ENV === "production" ? [] : ["query"];

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: logLevels,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
