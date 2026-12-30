import localFont from 'next/font/local';

/* Clash Grotesk is not in this repository: scripts/fetch-fonts.mjs says why, and gets it before a build. */
const clash = localFont({
  src: './ClashGrotesk-Variable.woff2',
  weight: '200 700',
  variable: '--font-clash',
});
const familjen = localFont({
  src: './FamiljenGrotesk-Variable-latin.woff2',
  weight: '400 700',
  variable: '--font-familjen',
});
/* Only the names of the stars are set in it. */
const plexMono = localFont({
  src: './IBMPlexMono-Medium-Latin1.woff2',
  weight: '500',
  variable: '--font-plex-mono',
  preload: false,
  adjustFontFallback: false,
});

export const fontVariables = `${clash.variable} ${familjen.variable} ${plexMono.variable}`;
