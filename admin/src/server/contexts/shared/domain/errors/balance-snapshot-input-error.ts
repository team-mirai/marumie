export class BalanceSnapshotInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BalanceSnapshotInputError";
  }
}
