import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('bundled Scripture canon coverage', () => {
  it('checks the expected 66-book map for every full bundled translation', async () => {
    // not execFileSync: a worker that waits on a child for a minute cannot hear the test runner (scripts/breathe.mts says why that matters)
    const { stdout: output } = await promisify(execFile)(process.execPath, [path.resolve('scripts/verify-scripture-canon.mjs')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(output).toMatch(/de: 66 books, 1189 chapters, \d+ source verses; installed \d+ verses/);
    expect(output).toMatch(/es: 66 books, 1189 chapters, \d+ source verses; installed \d+ verses/);
    expect(output).toMatch(/hi: 66 books, 1189 chapters, \d+ source verses; installed \d+ verses/);
    expect(output).toMatch(/th: 66 books, 1189 chapters, \d+ source verses; installed \d+ verses/);
  }, 180_000); // reads every bundled translation in a child process: 54 s in a full run on a busy machine
});
