import { $, site } from './dom';
import { effects } from './effects';
import { listenToCopy } from './copy-address';
import { listenToForm } from './form';
import { listenToLanguage } from './language';
import { listenToPhrases } from './phrases';
import { listenToPlaces } from './places';
import { listenToTooltips } from './tooltips';
import { isWaiting, listenWhileWaiting, showText, waiting } from './waiting';

let started = false;

/* until the browser has nothing better to do, or a fifth of a second. Safari does not say when that is. */
const idle = () =>
  new Promise<void>((done) => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => done(), { timeout: 200 });
    else setTimeout(done, 50);
  });

/* The page itself: words, languages, the form, copying the address. All of it works with or without the scene, which
   is a file of its own and is only fetched where it can run.

   It works on the markup directly and not through React: the scene moves that same markup sixty times a second, and
   there should be one owner of it. React has rendered it, on the server, and never touches it again. */
export async function start() {
  if (started) return;
  started = true;
  site.dataset.awake = '';
  listenToPhrases();
  listenToLanguage();
  listenToForm();
  listenToCopy();
  listenToPlaces();
  listenToTooltips();
  listenWhileWaiting();

  try {
    /* The browser waits here for its graphics process, which is busy starting up itself at first. */
    await idle();
    /* the scene finds this same context on the canvas */
    const context = $<HTMLCanvasElement>('#gl').getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!context) throw new Error('No WebGL 2 here');
    const scene = await import('@/scene');
    await scene.start();
  } catch (error) {
    console.info('Text version:', error);
    clearTimeout(waiting.timer);
    effects.on = false;
    site.classList.remove('on');
    if (isWaiting()) showText();
    $('#mode').hidden = true;
    $('#snd').hidden = true;
  }
}
