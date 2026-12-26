export interface AddressCandidate {
  companyName: string;
  postalCode: string | null;
  address: string;
  confidence: "high" | "medium" | "low";
  source: string;
}

export interface AddressSearchData {
  candidates: AddressCandidate[];
  searchQuery: string;
}

export type AddressSearchError =
  | { type: "API_ERROR"; message: string; retryable: boolean }
  | { type: "TIMEOUT"; message: string }
  | { type: "RATE_LIMIT"; retryAfter: number }
  | { type: "NO_RESULTS"; message: string };

export type AddressSearchResult =
  { success: true; data: AddressSearchData } | { success: false; error: AddressSearchError };
