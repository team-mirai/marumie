import "server-only";
import { invalidateWebappCache } from "@/server/contexts/shared/application/services/invalidate-webapp-cache";
import {
  assertValidIds,
  ExpenditureGroupError,
  validateGroupOrder,
} from "@/server/contexts/research-fund/domain/models/expenditure-group";
import type { ExpenditureGroupRepository } from "@/server/contexts/research-fund/domain/repositories/expenditure-group-repository.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";

export class ReorderExpenditureGroupsUsecase {
  constructor(
    private repository: ExpenditureGroupRepository,
    private cacheInvalidator: ICacheInvalidator,
  ) {}

  async execute(bookId: string, groupIds: readonly string[]) {
    assertValidIds(bookId, ...groupIds);
    const order = validateGroupOrder(groupIds);
    if (order.status === "invalid") throw new ExpenditureGroupError(order.errors[0].message);
    if (order.value.length === 0) return { cacheWarning: null };
    await this.repository.reorder(bookId, order.value);
    return { cacheWarning: await invalidateWebappCache(this.cacheInvalidator) };
  }
}
