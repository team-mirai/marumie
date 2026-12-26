export type DonorType = "individual" | "corporation" | "political_organization";

export interface Donor {
  id: string;
  donorType: DonorType;
  name: string;
  address: string | null;
  occupation: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DonorWithUsage extends Donor {
  usageCount: number;
}

export interface CreateDonorInput {
  donorType: DonorType;
  name: string;
  address: string | null;
  occupation: string | null;
}

export interface UpdateDonorInput {
  donorType?: DonorType;
  name?: string;
  address?: string | null;
  occupation?: string | null;
}

export const MAX_NAME_LENGTH = 120;
export const MAX_ADDRESS_LENGTH = 120;
export const MAX_OCCUPATION_LENGTH = 50;

export const DONOR_TYPE_LABELS: Record<DonorType, string> = {
  individual: "個人",
  corporation: "法人",
  political_organization: "政治団体",
};

export const VALID_DONOR_TYPES = Object.keys(DONOR_TYPE_LABELS) as DonorType[];

function isValidDonorType(value: string): value is DonorType {
  return VALID_DONOR_TYPES.includes(value as DonorType);
}

export function parseDonorType(value: string): DonorType | null {
  const normalized = value.trim().toLowerCase();
  return isValidDonorType(normalized) ? normalized : null;
}

export function buildDonorMatchKey(
  name: string,
  address: string | null,
  donorType: DonorType,
): string {
  return JSON.stringify({ name, address: address ?? "", donorType });
}

interface DonorInputDraft {
  donorType: DonorType | null;
  name: string;
  address: string | null;
  occupation: string | null;
}

export function normalizeDonorInput<T extends DonorType | null>(
  input: DonorInputDraft & { donorType: T },
): DonorInputDraft & { donorType: T } {
  const occupation = input.occupation?.trim() || null;
  return {
    donorType: input.donorType,
    name: input.name.trim(),
    address: input.address?.trim() || null,
    occupation: input.donorType === null || input.donorType === "individual" ? occupation : null,
  };
}

export function validateDonorInput(input: DonorInputDraft): string[] {
  const errors: string[] = [];

  if (input.name.length === 0) {
    errors.push("名前は必須です");
  } else if (input.name.length > MAX_NAME_LENGTH) {
    errors.push(`名前は${MAX_NAME_LENGTH}文字以内で入力してください`);
  }

  if (input.donorType === null) {
    errors.push("寄付者種別は必須です");
  } else if (!isValidDonorType(input.donorType)) {
    errors.push("無効な寄付者種別です");
  }

  if (input.address && input.address.length > MAX_ADDRESS_LENGTH) {
    errors.push(`住所は${MAX_ADDRESS_LENGTH}文字以内で入力してください`);
  }

  // why: 政治資金規正法は、個人の寄附に寄附者の職業の記載を求めている
  if (input.donorType === "individual" && !input.occupation) {
    errors.push("個人の場合、職業は必須です");
  } else if (input.occupation && input.occupation.length > MAX_OCCUPATION_LENGTH) {
    errors.push(`職業は${MAX_OCCUPATION_LENGTH}文字以内で入力してください`);
  }

  return errors;
}

export function prepareDonorInput(
  input: CreateDonorInput,
): { success: true; input: CreateDonorInput } | { success: false; errors: string[] } {
  const normalized = normalizeDonorInput(input);
  const errors = validateDonorInput(normalized);
  return errors.length > 0 ? { success: false, errors } : { success: true, input: normalized };
}

export function duplicateDonorRejectionReason(
  candidate: Pick<Donor, "name" | "address" | "donorType">,
  existingDonors: readonly Donor[],
  current?: Donor,
): string | null {
  const key = buildDonorMatchKey(candidate.name, candidate.address, candidate.donorType);
  if (current && buildDonorMatchKey(current.name, current.address, current.donorType) === key) {
    return null;
  }
  const duplicate = existingDonors.some(
    (donor) =>
      donor.id !== current?.id &&
      buildDonorMatchKey(donor.name, donor.address, donor.donorType) === key,
  );
  return duplicate ? "同じ名前・住所・種別の組み合わせが既に存在します" : null;
}

export function donorDeletionRejectionReason(_usageCount: number): string | null {
  return null;
}
