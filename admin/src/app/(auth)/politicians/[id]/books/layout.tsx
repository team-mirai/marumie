import "server-only";
import { ReadOnlyNotice } from "@/client/components/common/ReadOnlyNotice";
import { ResearchFundWriteAccessProvider } from "@/client/components/research-fund/ResearchFundWriteAccess";
import { loadResearchFundWritePermission } from "@/server/contexts/auth/presentation/loaders/require-research-fund-writer";

// why: Next.js のレイアウトはクライアント遷移で再実行されないので、ロールのガードは各ページで行う
export default async function PoliticianBooksLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const [{ id }, canWriteFor] = await Promise.all([params, loadResearchFundWritePermission()]);
  const canWrite = canWriteFor(id);
  return (
    <ResearchFundWriteAccessProvider canWrite={canWrite}>
      {!canWrite && <ReadOnlyNotice scope="議員室" />}
      {children}
    </ResearchFundWriteAccessProvider>
  );
}
