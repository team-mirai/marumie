import type { PayeeAddressSearchData } from "@/server/contexts/research-fund/domain/models/payee-address-search";

export interface PayeeAddressSearchGateway {
  search(prompt: string, name: string): Promise<PayeeAddressSearchData>;
}
