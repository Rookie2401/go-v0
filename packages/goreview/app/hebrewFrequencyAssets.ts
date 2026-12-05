import { gzipSync } from 'node:zlib';
import { buildHebrewFormFrequency, type HebrewFormFrequencyIndex } from './hebrewFrequency.ts';

export { buildHebrewFormFrequency };
export type { HebrewFormFrequencyAsset, HebrewFormFrequencyIndex, HebrewFrequencySource } from './hebrewFrequency.ts';

/** Deterministic gzip bytes for the shipped on-demand data file. */
export function gzipHebrewFormFrequency(index: HebrewFrequencyIndexLike): Buffer {
  return gzipSync(Buffer.from(`${JSON.stringify(buildHebrewFormFrequency(index))}\n`, 'utf8'), { level: 9 });
}

type HebrewFrequencyIndexLike = HebrewFormFrequencyIndex;
