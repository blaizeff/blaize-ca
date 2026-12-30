import type { ReactNode } from 'react';
import { Document } from '@/components/Document';
import { metadataIn } from '@/content/metadata';

export { viewport } from '@/content/metadata';
export const metadata = metadataIn('en');

export default function Layout({ children }: { children: ReactNode }) {
  return <Document language="en">{children}</Document>;
}
