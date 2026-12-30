export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** 0 up to a, 1 from b on, and an even curve between the two. */
export const smoothstep = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
