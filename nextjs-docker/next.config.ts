import { existsSync, readFileSync } from 'node:fs';
import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';

/* What lies where in the files with the sounds. scripts/fetch-sound.mjs puts both into public/sound before a build. For
   anything else than a build the table of the free ones will do. */
function soundsFor(phase: string) {
  const fetched = 'public/sound/ember.json';
  if (existsSync(fetched)) return readFileSync(fetched, 'utf8');
  if (phase === PHASE_PRODUCTION_BUILD) throw new Error('The sounds are not there: run npm run build');
  return readFileSync('sound/free/ember.json', 'utf8');
}

const configFor = (phase: string): NextConfig => ({
  /* the whole site as plain files in out/. What a server would add to them is in public/_redirects,
     public/_headers and scripts/write-policies.mjs */
  output: 'export',
  /* the code is public anyway */
  productionBrowserSourceMaps: true,
  /* `next dev` writes no files of its own into the repository */
  agentRules: false,
  /* The two languages have a document each, so the page for an unknown address needs one of its own. */
  experimental: { globalNotFound: true },
  env: { sounds: soundsFor(phase) },
});

export default configFor;
