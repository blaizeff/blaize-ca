/* Clash Grotesk is free to use and to self-host, but its licence (ITF Free Font License 2.0, sections 01 and 02)
   does not allow passing the file on through a repository, nor subsetting or converting it. So it is not in this
   one: it is fetched from its publisher before the first build, unchanged, and then served by the site itself. */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../fonts/ClashGrotesk-Variable.woff2', import.meta.url);
const source =
  'https://cdn.fontshare.com/wf/5TRO2J3HJNIQODLQ4CTSMGSLAWSE5YUY/GHXENXHZCDIOE5E73364PNNASRNO3JVW/GLZTRU2GIKPV5HYT3E6HDLWOXAWPNZDV.woff2';
const sha256 = '3c56fcff3a74054781e42a712f7dc2b874eec7a646c7282464c5d4cad1a36186';

const matches = (bytes) => createHash('sha256').update(bytes).digest('hex') === sha256;
const existing = await readFile(file).catch(() => null);

if (!existing || !matches(existing)) {
  const response = await fetch(source, { signal: AbortSignal.timeout(30_000) }).catch((error) => {
    throw new Error(`Could not reach ${new URL(source).host}: ${error.message}`);
  });
  if (!response.ok) throw new Error(`${source} answered ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!matches(bytes)) {
    throw new Error(
      'Clash Grotesk has changed at its source. Check the new file, then update sha256 in this script.',
    );
  }
  await writeFile(file, bytes);
  console.log('Fetched Clash Grotesk from Fontshare');
}
