import type { ReactNode } from 'react';
import { personIn } from '@/content/metadata';
import type { Language } from '@/content/site';
import { fontVariables } from '@/fonts';
import { stoneStyles } from '@/page/plain-stone';
import { timingStyles } from '@/page/timing';
import { Awake } from './Awake';
import '@/styles/index.css';

/* The document around the page, the same for both languages. `bare`: without the page's script. */
export function Document(props: { language: Language; bare?: boolean; children: ReactNode }) {
  const { language, bare, children } = props;
  return (
    <html lang={language} className={fontVariables} suppressHydrationWarning>
      <body>
        <style dangerouslySetInnerHTML={{ __html: timingStyles + stoneStyles }} />
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {children}
        {!bare && (
          <>
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(personIn(language)) }}
            />
            <Awake />
          </>
        )}
      </body>
    </html>
  );
}
