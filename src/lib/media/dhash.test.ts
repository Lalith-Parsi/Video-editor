import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DHASH_FRAME_BYTES,
  dhashFrames,
  dhashFromGray,
  hammingDistance,
  isLowDetail,
  minDistance,
} from "./dhash.ts";

const frame = (fn: (x: number, y: number) => number) =>
  Uint8Array.from({ length: DHASH_FRAME_BYTES }, (_, i) =>
    fn(i % 9, Math.floor(i / 9)),
  );

test("flat frame hashes to zero", () => {
  assert.equal(dhashFromGray(frame(() => 128)), "0000000000000000");
});

test("left-to-right falling gradient sets every bit", () => {
  assert.equal(dhashFromGray(frame((x) => 255 - x * 20)), "ffffffffffffffff");
});

test("rising gradient sets no bits", () => {
  assert.equal(dhashFromGray(frame((x) => x * 20)), "0000000000000000");
});

test("bit order is row-major, most significant first", () => {
  // only the first pixel of the first row is brighter than its neighbour
  const px = frame(() => 10);
  px[0] = 200;
  assert.equal(dhashFromGray(px), "8000000000000000");
  // only the last comparison of the last row
  const px2 = frame(() => 10);
  px2[7 * 9 + 7] = 200;
  assert.equal(dhashFromGray(px2), "0000000000000001");
});

test("small brightness changes keep the hash; structure changes move it", () => {
  const base = frame((x, y) => ((x * 37 + y * 91) % 200) + 20);
  const brighter = base.map((v) => Math.min(255, v + 15));
  assert.equal(dhashFromGray(base), dhashFromGray(brighter));
  const mirrored = frame((x, y) => base[y * 9 + (8 - x)]);
  assert.ok(hammingDistance(dhashFromGray(base), dhashFromGray(mirrored)) > 6);
});

test("rejects wrong frame size", () => {
  assert.throws(() => dhashFromGray(new Uint8Array(64)), RangeError);
});

test("hamming distance and multi-frame helpers", () => {
  assert.equal(hammingDistance("ffffffffffffffff", "0000000000000000"), 64);
  assert.equal(hammingDistance("00000000000000ff", "000000000000000f"), 4);
  const raw = new Uint8Array(DHASH_FRAME_BYTES * 2 + 5); // trailing partial frame ignored
  raw.set(
    frame((x) => 255 - x * 20),
    0,
  );
  const hashes = dhashFrames(raw);
  assert.deepEqual(hashes, ["ffffffffffffffff", "0000000000000000"]);
  assert.equal(minDistance(hashes, ["fffffffffffffff0"]), 4);
});

test("flat frames are low-detail; textured frames are not", () => {
  assert.equal(isLowDetail(frame(() => 0)), true);
  assert.equal(isLowDetail(frame((x) => 16 + (x % 2))), true);
  assert.equal(isLowDetail(frame((x, y) => (x * 29 + y * 53) % 256)), false);
});
