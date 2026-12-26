import "server-only";

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

// why: Vercel Cron は `Authorization: Bearer <CRON_SECRET>` を付けて呼ぶ
export function requireCronResponse(
  authorization: string | null,
  secret: string | undefined = process.env.CRON_SECRET,
): NextResponse | null {
  if (!secret || !authorization || !safeEqual(authorization, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
  }
  return null;
}

function safeEqual(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
