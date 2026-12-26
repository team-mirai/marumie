export interface PayeeAddressCandidate {
  companyName: string;
  postalCode: string | null;
  address: string;
  confidence: "high" | "medium" | "low";
  source: string;
}

export interface PayeeAddressSearchData {
  candidates: PayeeAddressCandidate[];
  searchQuery: string;
}

export type PayeeAddressSearchResult =
  | { success: true; data: PayeeAddressSearchData }
  | {
      success: false;
      error:
        | { type: "API_ERROR"; message: string; retryable: boolean }
        | { type: "TIMEOUT"; message: string }
        | { type: "RATE_LIMIT"; retryAfter: number }
        | { type: "NO_RESULTS"; message: string };
    };
