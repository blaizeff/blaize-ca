/* Puts the files with all sounds into public/sound before a build. There are two versions of them:

     sound/free     in this repository. Whoever has the repository may use and pass on what is in it.
     SOUND_SOURCE   the ones that were chosen for the site. A few of them may be heard there but not passed on, so they
                    lie elsewhere: SOUND_SOURCE is the https address of their ember.json, or its path on this
                    machine. The sound files lie beside it.

   Without SOUND_SOURCE the site gets the free version. If it is set and leads nowhere, or to something else, the build
   stops. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const target = new URL('../public/sound/', import.meta.url);
const given = process.env.SOUND_SOURCE?.trim();

function addressOf(source) {
  if (!source) return new URL('../sound/free/ember.json', import.meta.url);
  if (/^https:/i.test(source)) return new URL(source);
  if (/^[a-z]+:\/\//i.test(source)) throw new Error('SOUND_SOURCE has to be an https address or a file');
  return pathToFileURL(source);
}
const table = addressOf(given);

/* what follows a question mark, a key perhaps, belongs to every file */
function beside(name) {
  const address = new URL(name, table);
  address.search = table.search;
  return address;
}

/* The address may be a private one, so no message repeats it. */
async function read(address, name) {
  if (address.protocol === 'file:') {
    return readFile(address).catch((error) => {
      throw new Error(`Could not read ${name}: ${error.code}`);
    });
  }
  const response = await fetch(address, { signal: AbortSignal.timeout(30_000) }).catch((error) => {
    throw new Error(`Could not reach ${name}: ${error.cause?.code ?? error.name}`);
  });
  if (!response.ok) throw new Error(`Asked for ${name}, SOUND_SOURCE answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function parse(bytes) {
  try {
    const files = JSON.parse(bytes);
    if (
      files.length &&
      files.every(({ file, sha256, mark, at }) => /^[\w.-]+$/.test(file) && sha256 && mark && at)
    ) {
      return files;
    }
  } catch {
    /* said below */
  }
  throw new Error('SOUND_SOURCE does not lead to the ember.json of the sounds');
}

const bytes = await read(table, 'ember.json');
const files = parse(bytes);
await mkdir(target, { recursive: true });

for (const { file, sha256 } of files) {
  const matches = (content) => createHash('sha256').update(content).digest('hex') === sha256;
  const existing = await readFile(new URL(file, target)).catch(() => null);
  if (existing && matches(existing)) continue;
  const content = await read(beside(file), file);
  if (!matches(content)) throw new Error(`${file} is not the file that ember.json describes`);
  await writeFile(new URL(file, target), content);
}
await writeFile(new URL('ember.json', target), bytes);

/* what an earlier build has left there */
for (const name of await readdir(target)) {
  if (/^ember.*\.m4a$/.test(name) && !files.some(({ file }) => file === name))
    await rm(new URL(name, target));
}
console.log(
  given ? 'Sounds: the ones SOUND_SOURCE leads to' : 'Sounds: the free ones. SOUND_SOURCE is not set.',
);
