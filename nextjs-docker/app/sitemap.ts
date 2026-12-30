import type { MetadataRoute } from 'next';
import { languages, pathOf, siteUrl } from '@/content/site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const alternates = {
    languages: Object.fromEntries(languages.map((each) => [each, new URL(pathOf[each], siteUrl).href])),
  };
  return languages.map((each) => ({ url: new URL(pathOf[each], siteUrl).href, alternates }));
}
