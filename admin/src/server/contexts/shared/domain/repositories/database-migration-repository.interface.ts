export interface IDatabaseMigrationRepository {
  findLatestAppliedMigrationName(): Promise<string | null>;
}
