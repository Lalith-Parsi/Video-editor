import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BIO_MAX,
  HEADLINE_MAX,
  clip,
  mergeTags,
  ruleCoach,
  sanitizeCoach,
  type CoachInput,
} from "./profile-coach-rules.ts";

const base: CoachInput = {
  kind: "creator",
  headline: "Video editor for YouTube creators",
  bio: "I edit long-form YouTube videos and podcasts with tight pacing, clean captions and sound design that keeps viewers watching.",
  niches: ["YouTube"],
  styles: [],
  tools: ["Premiere Pro"],
  languages: ["English"],
  services: [],
  primaryDiscipline: "video_editor",
  secondaryDisciplines: [],
  reels: [
    {
      title: "Podcast clip",
      niche: "Podcasts",
      style: "Captions",
      discipline: "video_editor",
    },
    {
      title: "Gaming montage",
      niche: "Gaming",
      style: "Fast cuts",
      discipline: "video_editor",
    },
    {
      title: "Another podcast",
      niche: "podcasts",
      style: "Captions",
      discipline: "video_editor",
    },
  ],
};

test("ruleCoach suggests reel tags first (by frequency), then discipline suggestions, skipping existing ones", () => {
  const out = ruleCoach(base);
  assert.equal(out.headline, null);
  assert.equal(out.bio, null);
  assert.deepEqual(out.niches.slice(0, 2), ["Podcasts", "Gaming"]);
  assert.ok(!out.niches.includes("YouTube"));
  assert.deepEqual(out.styles.slice(0, 2), ["Captions", "Fast cuts"]);
  assert.ok(!out.tools.some((t) => t.toLowerCase() === "premiere pro"));
  assert.ok(out.tools.includes("DaVinci Resolve"));
  for (const list of [out.niches, out.styles, out.tools])
    assert.ok(list.length <= 5);
});

test("ruleCoach tips cover a missing bio, headline and too few reels", () => {
  const tips = ruleCoach({
    ...base,
    headline: null,
    bio: "",
    reels: [base.reels[0]],
  }).tips.join(" | ");
  assert.match(tips, /Add a bio/);
  assert.match(tips, /headline/);
  assert.match(tips, /Upload at least 3 reels \(you have 1\)/);
});

test("ruleCoach has no reel/bio tips for a complete profile", () => {
  const tips = ruleCoach({ ...base, styles: ["Cinematic"] }).tips;
  assert.deepEqual(tips, []);
});

test("ruleCoach tells agencies to list services", () => {
  const tips = ruleCoach({ ...base, kind: "agency" }).tips;
  assert.ok(tips.some((t) => /services/.test(t)));
});

test("ruleCoach respects the 10-tag cap", () => {
  const full = Array.from({ length: 10 }, (_, i) => `Niche ${i}`);
  assert.deepEqual(ruleCoach({ ...base, niches: full }).niches, []);
  const nine = full.slice(0, 9);
  assert.equal(ruleCoach({ ...base, niches: nine }).niches.length, 1);
});

test("sanitizeCoach drops invented tags and clips text", () => {
  const out = sanitizeCoach(base, {
    headline: "x ".repeat(100),
    bio: "word ".repeat(200),
    niches: ["Podcasts", "Netflix originals", "youtube", "gaming"],
    styles: ["Captions"],
    tools: ["Blender", "DaVinci Resolve"],
    tips: ["Upload more reels"],
  });
  assert.ok(out.headline && out.headline.length <= HEADLINE_MAX);
  assert.ok(out.bio && out.bio.length <= BIO_MAX);
  assert.deepEqual(out.niches, ["Podcasts", "Gaming"]);
  assert.deepEqual(out.styles, ["Captions"]);
  assert.deepEqual(out.tools, ["DaVinci Resolve"]);
  assert.deepEqual(out.tips, ["Upload more reels"]);
});

test("sanitizeCoach returns null for an unchanged headline", () => {
  const out = sanitizeCoach(base, {
    headline: base.headline!,
    bio: "",
    niches: [],
    styles: [],
    tools: [],
    tips: [],
  });
  assert.equal(out.headline, null);
  assert.equal(out.bio, null);
});

test("clip cuts at a word boundary", () => {
  assert.equal(clip("hello wonderful world", 17), "hello wonderful");
  assert.equal(clip("short", 12), "short");
});

test("mergeTags keeps existing tags, de-duplicates and caps at 10", () => {
  assert.deepEqual(mergeTags(["YouTube"], ["youtube", "Gaming"]), [
    "YouTube",
    "Gaming",
  ]);
  const many = Array.from({ length: 12 }, (_, i) => `T${i}`);
  assert.equal(mergeTags([], many).length, 10);
});
