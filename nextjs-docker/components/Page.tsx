import type { Language } from '@/content/site';
import { Contact } from './Contact';
import { FirstFrame } from './FirstFrame';
import { Navigation } from './Navigation';
import { Start } from './Start';
import { Tools } from './Tools';
import { Work } from './Work';
import { WordmarkSource } from './Wordmark';

/* The whole site. This markup is complete without any script: it is the text version. The scene draws behind it and
   moves it about, so React renders it once, in the build, and leaves it alone from then on (see page/index.ts). */
export function Page({ language }: { language: Language }) {
  return (
    <>
      <WordmarkSource />
      <div className="site boot" id="site" suppressHydrationWarning>
        <canvas className="gl" id="gl" aria-hidden="true" />
        <div className="names" id="names" aria-hidden="true" />
        <Navigation language={language} />
        <Tools language={language} />
        <main className="doc" id="doc">
          <Start language={language} />
          <FirstFrame language={language} />
          <Work language={language} />
          <Contact language={language} />
        </main>
        <canvas className="over" id="over" aria-hidden="true" />
        <p className="sr" id="live" aria-live="polite" />
      </div>
    </>
  );
}
