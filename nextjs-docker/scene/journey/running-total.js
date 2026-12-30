import { clamp, mix, smoothstep } from '@/page/math';

/* The rail. One number, t: 0 the start, 1 through the flame, 2 the middle page, 3 get in touch, 4 the start
   again. */
export const runningTotal = (knots, n, a, b) => {
  /* the running total of a curve given by its slope at a few places */
  const out = new Float64Array(n + 1);
  const at = (x) => {
    let i = 0;
    while (i < knots.length - 2 && x > knots[i + 1][0]) i++;
    const p = knots[i];
    const q2 = knots[i + 1];
    return mix(p[1], q2[1], smoothstep(p[0], q2[0], x));
  };
  for (let i = 1; i <= n; i++) {
    const x = a + ((b - a) * (i - 0.5)) / n;
    out[i] = out[i - 1] + (at(x) * (b - a)) / n;
  }
  return (x) => {
    const f = clamp((x - a) / (b - a), 0, 1) * n;
    const i = Math.min(n - 1, f | 0);
    return mix(out[i], out[i + 1], f - i);
  };
};
