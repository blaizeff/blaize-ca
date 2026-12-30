import { $ } from '@/page/dom';
import { state } from '@/page/state';
import { depart, jump } from './rail';

/* The way on: the line under the title. */
export function listenToWayOn() {
  $('#fuse').addEventListener('click', () => {
    if (state.reducedMotion) jump(2);
    else depart(1);
  });
}
