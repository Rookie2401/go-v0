/**
 * Hands the thread back to the event loop when a quarter of a second has passed since it last did.
 *
 * Why: the long audits (a deck audit, the import proof, the Korean sweep) are loops of synchronous work, and awaiting a value that is
 * already there never lets a message in. Run under vitest, a worker that is busy for more than a minute cannot hear the runner's replies:
 * vitest then reports "Timeout calling onTaskUpdate" as an unhandled error and ends the whole run with exit code 1 although no test
 * failed (found 2026-12-02, in a full run on a busy machine). One `await breathe()` per item of a long loop is enough.
 */
let last = Date.now();
export async function breathe(): Promise<void> {
  if (Date.now() - last < 250) return;
  await new Promise<void>((resolve) => { setImmediate(resolve); });
  last = Date.now();
}
