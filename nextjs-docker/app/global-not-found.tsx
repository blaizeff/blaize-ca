import type { Metadata } from 'next';
import Link from 'next/link';
import { Document } from '@/components/Document';
import { Wordmark, WordmarkSource } from '@/components/Wordmark';
import { textIn } from '@/content/site';

export { viewport } from '@/content/metadata';
export const metadata: Metadata = { title: textIn('en', 'notFound'), robots: { index: false } };

export default function NotFound() {
  return (
    <Document language="en" bare>
      <WordmarkSource />
      <main className="lost">
        <Link href="/" prefetch={false} aria-label={textIn('en', 'home')}>
          <Wordmark className="logo" viewBox="0 0 159.42 53.34" />
        </Link>
        <h1>{textIn('en', 'notFound')}</h1>
        <p lang="fr">{textIn('fr', 'notFound')}</p>
      </main>
    </Document>
  );
}
