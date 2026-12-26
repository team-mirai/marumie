export interface ICacheInvalidator {
  invalidateWebappCache(): Promise<void>;
}
