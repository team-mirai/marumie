export interface IOrganizationPhotoStorage {
  createSignedUrl(photoPath: string, expiresIn: number): Promise<string>;
}
