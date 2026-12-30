/* Takes the pictures that other sites show with a link to this one: the start page, in both languages.
   Run it after a build, whenever the start page looks different: npm run share-images */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const port = 3499;
const address = `http://127.0.0.1:${port}`;
const server = spawn('npx', ['wrangler', 'dev', '--ip', '127.0.0.1', '--port', String(port)], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  stdio: 'ignore',
});

try {
  for (let i = 0; i < 50 && !(await fetch(address).catch(() => null)); i++) {
    await new Promise((done) => setTimeout(done, 200));
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, bypassCSP: true });
  for (const language of ['en', 'fr']) {
    await page.goto(address + (language === 'fr' ? '/fr' : '/'));
    await page.locator('#site.on').waitFor();
    await page.addStyleTag({ content: '.nav, .tools, .fuse { visibility: hidden }' });
    /* the flame has caught */
    await page.locator('#start:not(.asleep)').waitFor();
    await page.waitForTimeout(700);
    await page.screenshot({
      path: new URL(`../public/share-${language}.jpg`, import.meta.url).pathname,
      quality: 88,
    });
  }
  await browser.close();
} finally {
  server.kill();
}
