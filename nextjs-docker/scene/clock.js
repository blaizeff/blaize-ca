import { loop } from './runtime';

export const jobs = [];
export const later = (s, fn, tag) => {
  jobs.push({ t: loop.clock + s, fn, tag });
};
export const cancel = (tag) => {
  for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].tag === tag) jobs.splice(i, 1);
};
export const runJobs = () => {
  if (!jobs.length) return;
  const due = jobs.filter((j) => j.t <= loop.clock).sort((a, b) => a.t - b.t);
  due.forEach((j) => {
    const i = jobs.indexOf(j);
    if (i >= 0) {
      jobs.splice(i, 1);
      j.fn();
    }
  });
};
export const between = (a, b) => a + Math.random() * (b - a);
export const now = () => performance.now();
