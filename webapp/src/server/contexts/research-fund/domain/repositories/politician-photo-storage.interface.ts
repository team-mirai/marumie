export interface PoliticianPhotoStorage {
  createSignedUrl(photoPath: string, expiresIn: number): Promise<string>;
}
