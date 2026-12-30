export type Stop = 0 | 2 | 3;

/* Where the visitor comes in: 0 the start, 2 the middle page, 3 the contact page. A new visit begins at the start, a
   link can lead further, and a reload loses neither the place nor the choice of the text version.
   Like the functions in hero.ts this one stands on its own. */
export function arrival(): { at: Stop; text: boolean } {
  const linked = location.hash === '#contact' ? 3 : location.hash === '#work' ? 2 : 0;
  try {
    const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const place = JSON.parse(sessionStorage.getItem('blaize.place') || 'null');
    if (place && /reload|back/.test(navigation.type)) {
      return { at: place.at === 2 || place.at === 3 ? place.at : 0, text: !!place.text };
    }
  } catch {
    /* a frame may refuse storage: then nothing is kept, and nothing breaks */
  }
  return { at: linked, text: false };
}
