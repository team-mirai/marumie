export const PoliticalOrganizationDeletion = {
  rejectionReason(transactionCount: number): string | null {
    if (transactionCount > 0) {
      return `この政治団体には${transactionCount}件の取引が紐づいているため削除できません。`;
    }
    return null;
  },
};
