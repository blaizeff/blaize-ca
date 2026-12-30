/* A hundredth of a second of nothing. */
const silence = `data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACA${'gICA'.repeat(26)}gA==`;

/** Whether the page may be heard without a press. An audio context would only try, and complain on the console. */
export async function mayPlay() {
  if (navigator.getAutoplayPolicy) return navigator.getAutoplayPolicy('audiocontext') === 'allowed';
  try {
    await new Audio(silence).play();
    return true;
  } catch {
    return false;
  }
}
