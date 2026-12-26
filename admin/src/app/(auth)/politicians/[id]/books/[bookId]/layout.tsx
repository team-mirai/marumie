import "server-only";

// why: Vercel の関数は既定の実行時間を超えると打ち切られる。配下のサーバーアクションは LLM の応答を待つ
export const maxDuration = 300;

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return children;
}
