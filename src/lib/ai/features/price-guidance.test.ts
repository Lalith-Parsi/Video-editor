import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseScope,
  formatDollars,
  templateExplanation,
  toGuidance,
} from "./price-guidance-format.ts";

const row = (sampleSize: number, p25 = 20_000, p50 = 40_000, p75 = 45_000) => ({
  sampleSize,
  p25,
  p50,
  p75,
});

test("country sample is used when it has at least 5 prices, else global", () => {
  assert.equal(chooseScope(row(5), row(40)).scope, "country");
  assert.equal(chooseScope(row(4), row(40)).scope, "global");
  assert.equal(chooseScope(null, row(40)).scope, "global");
});

test("template sentence uses only the given numbers", () => {
  assert.equal(
    templateExplanation({
      audience: "creator",
      kind: "creator",
      discipline: "3d_artist",
      scope: "global",
      country: null,
      row: row(12),
    }),
    "Most 3D artists on Ritmo.ai set starting rates between $200 and $450; the middle is $400.",
  );
  assert.match(
    templateExplanation({
      audience: "agency",
      kind: "agency",
      discipline: null,
      scope: "country",
      country: "PT",
      row: row(6, 500_000, 650_000, 900_000),
    }),
    /^Most agencies in Portugal on Ritmo\.ai have typical projects starting between \$5,000 and \$9,000; the middle is \$6,500\.$/,
  );
});

test("not enough data below 5 prices", () => {
  const g = toGuidance({
    audience: "hirer",
    kind: "creator",
    discipline: "illustrator",
    country: "NG",
    countryRow: row(1),
    globalRow: row(3),
  });
  assert.equal(g.enoughData, false);
  assert.equal(g.scope, "global");
  assert.equal(g.sampleSize, 3);
  assert.equal(g.p50, null);
  assert.match(g.explanation, /Not enough data/);
});

test("dollar formatting", () => {
  assert.equal(formatDollars(20_000), "$200");
  assert.equal(formatDollars(150_000), "$1,500");
  assert.equal(formatDollars(1_250_000), "$12.5k");
});
