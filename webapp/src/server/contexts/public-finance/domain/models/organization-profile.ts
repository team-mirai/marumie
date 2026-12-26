export interface OrganizationProfile {
  websiteUrl: string | null;
  snsUrls: string[];
  photoVersion: string | null;
}

export const OrganizationProfile = {
  // why: ブラウザは同じ URL の画像をキャッシュから出すので、写真を差し替えるたびに変わるファイル名を版にして URL に付ける
  photoVersion(photoPath: string | null): string | null {
    if (!photoPath) return null;
    const fileName = photoPath.split("/").pop() ?? "";
    return fileName.replace(/\.[^.]*$/, "") || null;
  },
};
