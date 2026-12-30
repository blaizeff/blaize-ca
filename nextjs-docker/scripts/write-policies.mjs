/* Runs after the build and gives every page its Content-Security-Policy. It trusts nothing but this site's own files and
   the script of Cloudflare's visitor statistics, which Cloudflare adds to the pages when it serves them. The
   few scripts and styles that stand in the page itself are known by their fingerprints, which change with every build,
   and are too many for a line in public/_headers. So the policy stands in the page. */
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const out = new URL('../out/', import.meta.url);
const start = '<meta charSet="utf-8"/>';
const statistics = 'https://static.cloudflareinsights.com/beacon.min.js/';

/** The fingerprints of what stands in a page between <script> or <style> and its end. */
function fingerprints(page, tag) {
  const parts = page.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'));
  const own = [...parts].filter(([, attributes]) => !/\bsrc=|application\/ld\+json/.test(attributes));
  const all = own.map(([, , content]) => createHash('sha256').update(content).digest('base64'));
  return [...new Set(all)].map((each) => `'sha256-${each}'`).join(' ');
}

for (const name of (await readdir(out)).filter((each) => each.endsWith('.html'))) {
  const file = new URL(name, out);
  const page = await readFile(file, 'utf8');
  if (page.split(start).length !== 2) throw new Error(`${name} does not begin the way it used to`);
  const policy = [
    `default-src 'none'`,
    `script-src 'self' ${statistics} ${fingerprints(page, 'script')}`,
    `style-src 'self' ${fingerprints(page, 'style')}`,
    `connect-src 'self'`,
    `font-src 'self'`,
    `img-src 'self' data:`,
    `media-src data:`,
    `manifest-src 'self'`,
    `form-action 'self'`,
    `base-uri 'none'`,
  ].join('; ');
  await writeFile(
    file,
    page.replace(start, () => `${start}<meta http-equiv="Content-Security-Policy" content="${policy}"/>`),
  );
}
