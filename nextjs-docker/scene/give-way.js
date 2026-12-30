/* Long work is done in small pieces. Between them the browser gets its turn: to paint, and to answer a hand. */
const piece = 8; /* milliseconds */
let began = 0;

/* A message, for browsers without scheduler.yield. A timer would wait for a whole second in a hidden tab. */
const nextTurn = () =>
  globalThis.scheduler?.yield
    ? globalThis.scheduler.yield()
    : new Promise((done) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
          port1.close();
          done();
        };
        port2.postMessage(0);
      });

/** Await this between two steps. It costs nothing until a piece is full. */
export async function giveWay() {
  if (performance.now() - began < piece) return;
  await nextTurn();
  began = performance.now();
}
