import { MAX_SNS_URLS, isHttpUrl } from "@/shared/models/profile-links";

export const POLITICIAN_HOUSES = ["shugiin", "sangiin"] as const;
export type PoliticianHouse = (typeof POLITICIAN_HOUSES)[number];
export const POLITICIAN_HOUSE_LABELS: Record<PoliticianHouse, string> = {
  shugiin: "衆議院",
  sangiin: "参議院",
};

export interface PoliticianInput {
  name: string;
  slug: string;
  termStart: string;
  politicalOrganizationId: string;
  nameKana: string;
  house: PoliticianHouse | "";
  constituency: string;
  profileUrl: string;
  websiteUrl: string;
  snsUrls: string[];
}

export const POLITICIAN_PROFILE_KEYS = [
  "nameKana",
  "house",
  "constituency",
  "profileUrl",
  "websiteUrl",
  "snsUrls",
] as const satisfies readonly (keyof PoliticianInput)[];
export type PoliticianProfileInput = Pick<PoliticianInput, (typeof POLITICIAN_PROFILE_KEYS)[number]>;

export interface Politician extends PoliticianInput {
  id: string;
  politicalOrganizationName: string | null;
  isResearchFundPublic: boolean;
  researchFundComingSoonNote: string | null;
  photoPath: string | null;
}

export const RESEARCH_FUND_COMING_SOON_NOTE_MAX_LENGTH = 200;

export type PoliticianResearchFundPublicationChange =
  | { isResearchFundPublic: true; researchFundComingSoonNote: null }
  | { isResearchFundPublic: false };

const VALIDATION_CODES = {
  INVALID: "POLITICIAN_INVALID_INPUT",
} as const;

function invalid(path: string, message: string) {
  return {
    status: "invalid" as const,
    errors: [{ path, code: VALIDATION_CODES.INVALID, message, severity: "error" as const }],
  };
}

export const Politician = {
  isValidId(id: string) {
    return /^[1-9]\d*$/.test(id);
  },
  normalize(input: PoliticianInput): PoliticianInput {
    if (!input) return input;
    const trim = (value: unknown) => (typeof value === "string" ? value.trim() : value);
    return {
      ...input,
      name: trim(input.name),
      slug: trim(input.slug),
      nameKana: trim(input.nameKana),
      constituency: trim(input.constituency),
      profileUrl: trim(input.profileUrl),
      websiteUrl: trim(input.websiteUrl),
      snsUrls: Array.isArray(input.snsUrls)
        ? input.snsUrls.map(trim).filter((url) => url !== "")
        : input.snsUrls,
    } as PoliticianInput;
  },
  validate(input: PoliticianInput) {
    if (
      !input ||
      [
        input.name,
        input.slug,
        input.termStart,
        input.politicalOrganizationId,
        input.nameKana,
        input.house,
        input.constituency,
        input.profileUrl,
        input.websiteUrl,
      ].some((value) => typeof value !== "string") ||
      !Array.isArray(input.snsUrls) ||
      input.snsUrls.some((value) => typeof value !== "string")
    )
      return invalid("input", "入力内容を確認してください");
    if (!input.name.trim()) return invalid("name", "氏名を入力してください");
    if (!input.slug.trim()) return invalid("slug", "スラッグを入力してください");
    if (input.name.trim().length > 255 || input.slug.trim().length > 255)
      return invalid("input", "氏名・スラッグは255文字以内で入力してください");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug.trim()))
      return invalid("slug", "スラッグは半角英小文字・数字・ハイフンで入力してください");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.termStart))
      return invalid("termStart", "当選日を入力してください");
    const date = new Date(input.termStart);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== input.termStart)
      return invalid("termStart", "有効な当選日を入力してください");
    if (input.politicalOrganizationId && !/^[1-9]\d*$/.test(input.politicalOrganizationId))
      return invalid("politicalOrganizationId", "所属する政治団体を選択してください");
    if (input.nameKana.length > 255 || input.constituency.length > 255)
      return invalid("input", "ふりがな・選挙区は255文字以内で入力してください");
    if (input.house && !(POLITICIAN_HOUSES as readonly string[]).includes(input.house))
      return invalid("house", "院を選択してください");
    if (input.profileUrl && !isHttpUrl(input.profileUrl))
      return invalid("profileUrl", "プロフィールページの URL を正しく入力してください");
    if (input.websiteUrl && !isHttpUrl(input.websiteUrl))
      return invalid("websiteUrl", "公式サイトの URL を正しく入力してください");
    if (input.snsUrls.length > MAX_SNS_URLS)
      return invalid("snsUrls", `SNS の URL は${MAX_SNS_URLS}件までです`);
    const invalidSns = input.snsUrls.findIndex((url) => !isHttpUrl(url));
    if (invalidSns >= 0)
      return invalid("snsUrls", `SNS の URL（${invalidSns + 1}件目）を正しく入力してください`);
    return { status: "valid" as const };
  },
  setResearchFundPublic(isPublic: boolean) {
    if (typeof isPublic !== "boolean")
      return invalid("isResearchFundPublic", "公開するかを選択してください");
    const value: PoliticianResearchFundPublicationChange = isPublic
      ? { isResearchFundPublic: true, researchFundComingSoonNote: null }
      : { isResearchFundPublic: false };
    return { status: "valid" as const, value };
  },
  setResearchFundComingSoonNote(
    politician: Pick<Politician, "isResearchFundPublic">,
    note: string | null,
  ) {
    if (note === null) return { status: "valid" as const, value: null };
    if (typeof note !== "string")
      return invalid("researchFundComingSoonNote", "添え書きを入力してください");
    if (politician.isResearchFundPublic)
      return invalid(
        "researchFundComingSoonNote",
        "調研費を公開中の議員は「準備中」にできません。先に非公開にしてください",
      );
    const trimmed = note.trim();
    if (trimmed.length > RESEARCH_FUND_COMING_SOON_NOTE_MAX_LENGTH)
      return invalid(
        "researchFundComingSoonNote",
        `添え書きは${RESEARCH_FUND_COMING_SOON_NOTE_MAX_LENGTH}文字以内で入力してください`,
      );
    return { status: "valid" as const, value: trimmed };
  },
};
