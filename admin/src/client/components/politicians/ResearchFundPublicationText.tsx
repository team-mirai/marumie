export function ResearchFundPublicationText({
  isResearchFundPublic,
  researchFundComingSoonNote,
}: {
  isResearchFundPublic: boolean;
  researchFundComingSoonNote: string | null;
}) {
  if (isResearchFundPublic) return "公開中";
  return (
    <span className="text-muted-foreground">
      {researchFundComingSoonNote === null ? "非公開" : "非公開（準備中として表示）"}
    </span>
  );
}
