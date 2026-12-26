export class PoliticalOrganizationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PoliticalOrganizationInputError";
  }
}
