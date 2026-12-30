import { $$, site } from './dom';

/* The names under the icons in the corner. The style sheet shows them. Escape puts one away until the pointer or the
   keyboard comes to an icon again. */
export function listenToTooltips() {
  const tools = site.querySelector('.tools')!;
  const isShown = () =>
    !tools.classList.contains('told') && !!tools.querySelector(':is(:hover, :focus-visible)');
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !isShown()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      tools.classList.add('told');
    },
    true,
  );
  const again = () => tools.classList.remove('told');
  $$('.tool').forEach((tool) => {
    tool.addEventListener('pointerenter', again);
    tool.addEventListener('focus', again);
  });
}
