import { sortPoliticiansByKana } from "@/server/contexts/research-fund/domain/models/politician-order";

export const OFFICIAL_SITE_URL = "https://team-mir.ai/";

interface FooterSocialLink {
  name: string;
  href: string;
  icon: string;
}

export const FOOTER_SOCIAL_LINKS: readonly FooterSocialLink[] = [
  { name: "YouTube", href: "https://www.youtube.com/@team_mirai_jp", icon: "icon-yt.svg" },
  { name: "X（旧Twitter）", href: "https://x.com/team_mirai_jp", icon: "icon-x.svg" },
  {
    name: "LINE",
    href: "https://line.me/R/ti/p/@465hhyop?oat__id=5529589",
    icon: "icon-line2.svg",
  },
  { name: "Instagram", href: "https://www.instagram.com/team_mirai_jp/", icon: "icon-ig.svg" },
  { name: "Facebook", href: "https://www.facebook.com/teammirai.official", icon: "icon-fb.svg" },
  { name: "TikTok", href: "https://www.tiktok.com/@team_mirai_jp", icon: "icon-tiktok2.svg" },
];

export function socialLinkLabel(link: FooterSocialLink): string {
  return `チームみらいの${link.name}（別タブで開きます）`;
}

export function sortFooterPoliticiansByKana<T extends { slug: string; name: string }>(
  items: readonly T[],
  politiciansByYear: Readonly<Record<number, readonly { slug: string; nameKana: string | null }[]>>,
): T[] {
  const kanaBySlug = new Map<string, string>();
  for (const politicians of Object.values(politiciansByYear)) {
    for (const politician of politicians) {
      const kana = politician.nameKana?.trim();
      if (kana && !kanaBySlug.has(politician.slug)) kanaBySlug.set(politician.slug, kana);
    }
  }

  return sortPoliticiansByKana(
    items.map((item) => ({ item, name: item.name, nameKana: kanaBySlug.get(item.slug) ?? null })),
  ).map(({ item }) => item);
}
