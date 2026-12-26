// why: サーバー（UTC）の時計で数えると日本時間の 0〜9 時が前日扱いになる。
// 日本時間は夏時間の無い固定の UTC+9 なので、時差を足して暦日を取り出す
export function todayInJst(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
