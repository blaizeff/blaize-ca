'use client';

import { useEffect } from 'react';

/* The one part of the page that runs in the browser as a component. What it starts works on the finished markup and is
   started once, however often an effect runs. */
export function Awake() {
  useEffect(() => {
    import('@/page').then((page) => page.start());
  }, []);
  return null;
}
