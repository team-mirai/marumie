export type OrganizationKind = "party" | "group";

// why: 政治団体区分は収支報告書の様式（DANTAI_KBN）のコードで、01 が政党本部、02 が政党の支部
const PARTY_TYPE_CODES: readonly string[] = ["01", "02"];

export const OrganizationKind = {
  fromTypeCodes(typeCodes: readonly string[]): OrganizationKind {
    return typeCodes.some((code) => PARTY_TYPE_CODES.includes(code.trim())) ? "party" : "group";
  },
};
