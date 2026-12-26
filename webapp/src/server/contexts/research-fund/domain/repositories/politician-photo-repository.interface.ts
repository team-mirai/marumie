export interface PoliticianPhotoSource {
  isPublic: boolean;
  isComingSoon: boolean;
  photoPath: string | null;
}

export interface PoliticianPhotoRepository {
  findPhoto(slug: string): Promise<PoliticianPhotoSource | null>;
}
