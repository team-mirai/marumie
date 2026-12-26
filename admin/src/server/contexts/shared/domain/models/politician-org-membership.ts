interface CurrentPoliticianOrgMembership {
  id: string;
  politicalOrganizationId: string;
  startedOn: string;
}

interface PoliticianOrgMembershipReassignment {
  endings: { id: string; endedOn: string }[];
  start: { politicalOrganizationId: string; startedOn: string } | null;
}

interface PoliticianOrgMembershipReassignmentInput {
  isNewPolitician: boolean;
  termStart: string;
  current: CurrentPoliticianOrgMembership[];
  nextPoliticalOrganizationId: string;
  today: string;
}

export const PoliticianOrgMembership = {
  planReassignment(
    input: PoliticianOrgMembershipReassignmentInput,
  ): PoliticianOrgMembershipReassignment | null {
    const { isNewPolitician, termStart, current, nextPoliticalOrganizationId, today } = input;
    const unchanged =
      current.length === (nextPoliticalOrganizationId ? 1 : 0) &&
      current.every((m) => m.politicalOrganizationId === nextPoliticalOrganizationId);
    if (unchanged) return null;
    return {
      endings: current.map((m) => ({
        id: m.id,
        endedOn: m.startedOn > today ? m.startedOn : today,
      })),
      start: nextPoliticalOrganizationId
        ? {
            politicalOrganizationId: nextPoliticalOrganizationId,
            startedOn: isNewPolitician ? termStart : today,
          }
        : null,
    };
  },
};
