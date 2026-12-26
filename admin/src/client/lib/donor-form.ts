import type { DonorType } from "@/server/contexts/report/domain/models/donor";
import {
  normalizeDonorInput,
  validateDonorInput,
  VALID_DONOR_TYPES,
} from "@/server/contexts/report/domain/models/donor";

export interface DonorFormValues {
  donorType: DonorType;
  name: string;
  address: string;
  occupation: string;
}

export interface DonorFormSubmitData {
  donorType: DonorType;
  name: string;
  address: string | null;
  occupation: string | null;
}

export function resolveAllowedDonorTypes(allowedDonorTypes?: readonly DonorType[]): DonorType[] {
  return allowedDonorTypes && allowedDonorTypes.length > 0
    ? [...allowedDonorTypes]
    : [...VALID_DONOR_TYPES];
}

export function coerceDonorType(
  donorType: DonorType,
  allowedDonorTypes: readonly DonorType[],
): DonorType {
  return allowedDonorTypes.includes(donorType) ? donorType : allowedDonorTypes[0];
}

export function isDonorFormValid(values: DonorFormValues): boolean {
  return validateDonorInput(toDonorFormSubmitData(values)).length === 0;
}

export function toDonorFormSubmitData(values: DonorFormValues): DonorFormSubmitData {
  return normalizeDonorInput(values);
}
