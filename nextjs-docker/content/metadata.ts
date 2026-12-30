import type { Metadata, Viewport } from 'next';
import { descriptionIn, links, pathOf, siteUrl, textIn, type Language } from './site';

const locale: Record<Language, string> = { en: 'en_CA', fr: 'fr_CA' };

export const viewport: Viewport = { themeColor: '#0E1C29', colorScheme: 'dark' };

export function metadataIn(language: Language): Metadata {
  const title = textIn(language, 'title');
  const description = descriptionIn(language);
  const picture = {
    url: `/share-${language}.jpg`,
    width: 1200,
    height: 630,
    alt: `Blaize, ${textIn(language, 'role')}`,
  };
  return {
    metadataBase: new URL(siteUrl),
    title,
    description,
    alternates: {
      canonical: pathOf[language],
      languages: { en: pathOf.en, fr: pathOf.fr, 'x-default': pathOf.en },
    },
    openGraph: {
      type: 'website',
      siteName: 'Blaize',
      url: pathOf[language],
      title,
      description,
      images: picture,
      locale: locale[language],
      alternateLocale: locale[language === 'en' ? 'fr' : 'en'],
    },
    twitter: { card: 'summary_large_image', title, description, images: picture },
    icons: { icon: '/favicon.ico', apple: '/apple-icon.png' },
  };
}

export function personIn(language: Language) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'Blaize',
    url: siteUrl,
    email: `mailto:${links.email}`,
    jobTitle: textIn(language, 'role'),
    worksFor: { '@type': 'Organization', name: 'Wave Connect' },
    address: { '@type': 'PostalAddress', addressLocality: textIn(language, 'place'), addressCountry: 'CA' },
    sameAs: [links.github, links.linkedin],
  };
}
