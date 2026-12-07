import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatFromShape,
  mentions,
  ruleTagReel,
  sanitizeReelTags,
} from "./reel-tagging-rules.ts";

test("formatFromShape: vertical or <= 60 s is short", () => {
  assert.equal(
    formatFromShape({ width: 1080, height: 1920, durationS: 120 }),
    "short",
  );
  assert.equal(
    formatFromShape({ width: 1920, height: 1080, durationS: 45 }),
    "short",
  );
  assert.equal(
    formatFromShape({ width: 1920, height: 1080, durationS: 300 }),
    "long",
  );
  assert.equal(
    formatFromShape({ width: null, height: null, durationS: null }),
    null,
  );
});

test("mentions matches whole words and simple plurals", () => {
  assert.ok(mentions("Podcast clip with captions", "Podcasts"));
  assert.ok(mentions("Color grading reel", "Color grade"));
  assert.ok(mentions("New ad for a shoe brand", "Ads"));
  assert.ok(!mentions("Adventure travel film", "Ads"));
});

test("ruleTagReel uses the primary discipline and title keywords", () => {
  const out = ruleTagReel({
    title: "Podcast clip with animated captions",
    creatorDisciplines: ["video_editor", "motion_designer"],
    width: 1080,
    height: 1920,
    durationS: 30,
  });
  assert.equal(out.discipline, "video_editor");
  assert.equal(out.niche, "Podcasts");
  assert.equal(out.style, "Captions");
  assert.equal(out.format, "short");
  assert.ok(out.confidence > 0 && out.confidence <= 0.6);
});

test("ruleTagReel picks a secondary discipline when the title clearly points there", () => {
  const out = ruleTagReel({
    title: "Blender product renders, geometry nodes",
    creatorDisciplines: ["video_editor", "blender_artist"],
    width: 1920,
    height: 1080,
    durationS: 20,
  });
  assert.equal(out.discipline, "blender_artist");
  assert.equal(out.niche, "Product renders");
  assert.equal(out.style, "Geometry nodes");
  assert.deepEqual(out.tools, ["Blender"]);
});

test("ruleTagReel with no title or disciplines returns nulls", () => {
  const out = ruleTagReel({
    title: "",
    creatorDisciplines: [],
    width: null,
    height: null,
    durationS: null,
  });
  assert.deepEqual(
    { ...out, confidence: 0 },
    {
      discipline: null,
      niche: null,
      style: null,
      format: null,
      tools: [],
      confidence: 0,
    },
  );
});

test("sanitizeReelTags keeps disciplines to the creator's own and clamps values", () => {
  const out = sanitizeReelTags(
    {
      discipline: "illustrator",
      niche: "  Very long niche name that goes on and on and on forever  ",
      style: "",
      format: "long",
      tools: ["Blender", "blender", " "],
      confidence: 3,
    },
    ["video_editor"],
  );
  assert.equal(out.discipline, null);
  assert.ok(out.niche && out.niche.length <= 40);
  assert.equal(out.style, null);
  assert.deepEqual(out.tools, ["Blender"]);
  assert.equal(out.confidence, 1);
});
