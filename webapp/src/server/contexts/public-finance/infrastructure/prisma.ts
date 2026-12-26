import "server-only";

// why: クライアントを shared に集約したとき、既存の参照パスを残すために再輸出している
export { prisma } from "@/server/contexts/shared/infrastructure/prisma";
