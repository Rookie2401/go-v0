/**
 * After every test the worker lets one turn of the event loop pass, so the test runner's replies reach it.
 *
 * Why: awaiting an in-memory store or any value that is already there never lets a message in, and vitest does not wait a turn between
 * tests either. A file of such tests that runs for more than a minute (the bootstrap tests take 75 s in a full run on a busy machine)
 * is a worker the runner cannot reach for that minute: vitest reports "Timeout calling onTaskUpdate" as an unhandled error and the whole
 * run ends with exit code 1 although no test failed (found 2026-12-02). A single test that is busy for a minute needs its own pauses:
 * scripts/breathe.mts.
 *
 * The real setImmediate is taken here, when the file loads: a test that leaves fake timers on must not hold this hook.
 */
import { afterEach } from 'vitest';

const realSetImmediate = globalThis.setImmediate;
// The long limit: work a test left behind (the app's own background start-up, for one) runs in this same turn, ahead of the hook, and may
// take longer than the 10 s a hook gets by default. The hook only waits; it must never be what fails a test.
afterEach(() => new Promise<void>((resolve) => { realSetImmediate(resolve); }), 600_000);
