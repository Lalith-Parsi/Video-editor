/**
 * Difference hash (dHash) for perceptual near-duplicate detection. Pure: works on a 9×8 grayscale
 * frame (row-major, one byte per pixel, as ffmpeg's `-vf scale=9:8,format=gray -f rawvideo` emits).
 * Each of the 64 bits says whether a pixel is brighter than its right-hand neighbour.
 */

export const DHASH_WIDTH = 9;
export const DHASH_HEIGHT = 8;
export const DHASH_FRAME_BYTES = DHASH_WIDTH * DHASH_HEIGHT;

/** 64-bit dHash of one 9×8 grayscale frame, as 16 lower-case hex characters. */
export function dhashFromGray(pixels: Uint8Array | readonly number[]): string {
  if (pixels.length !== DHASH_FRAME_BYTES) {
    throw new RangeError(
      `dHash needs ${DHASH_FRAME_BYTES} grayscale pixels (9×8), got ${pixels.length}`,
    );
  }
  // built a nibble at a time (no BigInt: the app's TS target is ES2017)
  let hex = "";
  let nibble = 0;
  let bits = 0;
  for (let y = 0; y < DHASH_HEIGHT; y++) {
    for (let x = 0; x < DHASH_WIDTH - 1; x++) {
      const left = pixels[y * DHASH_WIDTH + x];
      const right = pixels[y * DHASH_WIDTH + x + 1];
      nibble = (nibble << 1) | (left > right ? 1 : 0);
      if (++bits === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bits = 0;
      }
    }
  }
  return hex;
}

/**
 * True for near-flat frames (black/white fades, solid title cards): their dHash is mostly noise
 * and would "match" any other flat frame, so they're left out of fingerprints.
 */
export function isLowDetail(
  pixels: Uint8Array | readonly number[],
  minStdDev = 4,
): boolean {
  let sum = 0;
  for (let i = 0; i < pixels.length; i++) sum += pixels[i];
  const mean = sum / pixels.length;
  let variance = 0;
  for (let i = 0; i < pixels.length; i++) variance += (pixels[i] - mean) ** 2;
  return Math.sqrt(variance / pixels.length) < minStdDev;
}

/** Splits concatenated raw 9×8 gray frames (ffmpeg rawvideo output) into one dHash per frame. */
export function dhashFrames(raw: Uint8Array): string[] {
  const out: string[] = [];
  for (
    let off = 0;
    off + DHASH_FRAME_BYTES <= raw.length;
    off += DHASH_FRAME_BYTES
  ) {
    out.push(dhashFromGray(raw.subarray(off, off + DHASH_FRAME_BYTES)));
  }
  return out;
}

/** Number of differing bits between two 64-bit hex hashes (0 = identical, 64 = opposite). */
export function hammingDistance(a: string, b: string): number {
  if (!/^[0-9a-f]{16}$/i.test(a) || !/^[0-9a-f]{16}$/i.test(b)) {
    throw new RangeError("dHash values must be 16 hex characters");
  }
  let bits = 0;
  for (let i = 0; i < 16; i++) {
    let x = Number.parseInt(a[i], 16) ^ Number.parseInt(b[i], 16);
    while (x) {
      bits += x & 1;
      x >>= 1;
    }
  }
  return bits;
}

/** Smallest distance between any frame of one fingerprint and any frame of another (as similar_reels does). */
export function minDistance(
  a: readonly string[],
  b: readonly string[],
): number {
  let best = 64;
  for (const ha of a)
    for (const hb of b) best = Math.min(best, hammingDistance(ha, hb));
  return best;
}
