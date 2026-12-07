import assert from "node:assert/strict";
import { test } from "node:test";
import {
  keywordScore,
  mergeSearchFilters,
  ruleParseSearch,
  searchKeywords,
} from "./smart-search-rules.ts";

test("budget phrases become a max budget in cents", () => {
  assert.equal(ruleParseSearch("3D artist under $200").budgetMaxCents, 20_000);
  assert.equal(ruleParseSearch("editor below 200 usd").budgetMaxCents, 20_000);
  assert.equal(
    ruleParseSearch("motion designer < $1k").budgetMaxCents,
    100_000,
  );
  assert.equal(ruleParseSearch("max 1,500 dollars").budgetMaxCents, 150_000);
  assert.equal(ruleParseSearch("wedding edit for $300").budgetMaxCents, 30_000);
  assert.equal(ruleParseSearch("up to 2.5k").budgetMaxCents, 250_000);
});

test("durations and counts are not budgets", () => {
  assert.equal(ruleParseSearch("reels under 30 seconds").budgetMaxCents, null);
  assert.equal(ruleParseSearch("max 3 revisions").budgetMaxCents, null);
  assert.equal(
    ruleParseSearch("under 2 minutes explainer").budgetMaxCents,
    null,
  );
});

test("language names become a language filter", () => {
  assert.equal(
    ruleParseSearch("Spanish speaking video editor").language,
    "Spanish",
  );
  assert.equal(ruleParseSearch("editor who speaks hindi").language, "Hindi");
  assert.equal(
    ruleParseSearch("Portuguese motion designer").language,
    "Portuguese",
  );
  assert.equal(ruleParseSearch("tagalog podcast editor").language, "Filipino");
  // The language word isn't also read as a country.
  assert.equal(ruleParseSearch("Spanish speaking video editor").country, null);
});

test("country names and demonyms become ISO codes", () => {
  assert.equal(ruleParseSearch("illustrator from Brazil").country, "BR");
  assert.equal(ruleParseSearch("Nigerian video editor").country, "NG");
  assert.equal(ruleParseSearch("blender artist based in the UK").country, "GB");
  assert.equal(ruleParseSearch("editor in US").country, "US");
  assert.equal(ruleParseSearch("South African animator").country, "ZA");
  assert.equal(ruleParseSearch("3d artist in india").country, "IN");
  // Ordinary words aren't countries.
  assert.equal(ruleParseSearch("help us cut a trailer").country, null);
  assert.equal(ruleParseSearch("indian wedding films").country, "IN");
  assert.equal(ruleParseSearch("family reunion highlight video").country, null);
});

test("disciplines come from inferDisciplines, format words don't count", () => {
  assert.equal(
    ruleParseSearch("Blender product renders").discipline,
    "blender_artist",
  );
  assert.equal(ruleParseSearch("3D artist under $200").discipline, "3d_artist");
  assert.equal(
    ruleParseSearch("children's book illustrator").discipline,
    "illustrator",
  );
  assert.equal(
    ruleParseSearch("explainer animation").discipline,
    "motion_designer",
  );
  assert.equal(ruleParseSearch("podcast editor").discipline, "video_editor");
  assert.equal(ruleParseSearch("tiktok ads").discipline, null);
});

test("agency and studio words set kind", () => {
  assert.equal(ruleParseSearch("video agency for DTC brands").kind, "agency");
  assert.equal(ruleParseSearch("animation studio").kind, "agency");
  assert.equal(ruleParseSearch("freelancer for gaming edits").kind, "creator");
  assert.equal(ruleParseSearch("gaming editor").kind, null);
});

test("short vs long format", () => {
  assert.equal(ruleParseSearch("tiktok ads editor").format, "short");
  assert.equal(ruleParseSearch("Instagram reels").format, "short");
  assert.equal(ruleParseSearch("short form captions").format, "short");
  assert.equal(ruleParseSearch("long-form documentary editor").format, "long");
  assert.equal(ruleParseSearch("youtube video editor").format, "long");
  assert.equal(ruleParseSearch("editor on short notice").format, null);
  assert.equal(
    ruleParseSearch("turn long-form podcasts into shorts").format,
    null,
  );
});

test("niches and styles map to known labels", () => {
  const r = ruleParseSearch("cinematic wedding editor");
  assert.equal(r.niche, "Weddings");
  assert.equal(r.style, "Cinematic");
  assert.equal(
    ruleParseSearch("podcast clips with captions").niche,
    "Podcasts",
  );
  assert.equal(
    ruleParseSearch("podcast clips with captions").style,
    "Captions",
  );
});

test("a combined query", () => {
  const r = ruleParseSearch(
    "Spanish-speaking 3D artist from Mexico for product renders under $500",
  );
  assert.deepEqual(
    { ...r, semanticQuery: undefined },
    {
      kind: null,
      discipline: "3d_artist",
      niche: "Product renders",
      style: null,
      language: "Spanish",
      country: "MX",
      budgetMaxCents: 50_000,
      format: null,
      semanticQuery: undefined,
    },
  );
  assert.match(r.semanticQuery, /3D artist/);
  assert.match(r.semanticQuery, /product renders/);
  assert.doesNotMatch(r.semanticQuery, /\$|500|Mexico|Spanish/);
});

test("semantic query drops filler and parsed parts", () => {
  assert.equal(
    ruleParseSearch("find me a 3D artist under $200").semanticQuery,
    "3D artist",
  );
  assert.equal(ruleParseSearch("under $200").semanticQuery, "");
  assert.equal(ruleParseSearch("   ").semanticQuery, "");
  assert.equal(ruleParseSearch("").kind, null);
});

test("Claude's parse is merged over the rules, invalid values ignored", () => {
  const rules = ruleParseSearch(
    "cinematic wedding editor in Brazil under $300",
  );
  const merged = mergeSearchFilters(rules, {
    kind: "creator",
    discipline: "not_a_discipline",
    niche: "weddings",
    style: "Made up style",
    language: "portuguese",
    country: "pt",
    budgetMaxCents: -5,
    format: "short",
    semanticQuery: "cinematic wedding films",
  });
  assert.equal(merged.kind, "creator");
  assert.equal(merged.discipline, "video_editor"); // rule value kept
  assert.equal(merged.niche, "Weddings");
  assert.equal(merged.style, "Cinematic"); // rule value kept
  assert.equal(merged.language, "Portuguese");
  assert.equal(merged.country, "PT");
  assert.equal(merged.budgetMaxCents, 30_000); // rule value kept
  assert.equal(merged.format, "short");
  assert.equal(merged.semanticQuery, "cinematic wedding films");

  const nulls = mergeSearchFilters(rules, {
    kind: null,
    discipline: null,
    niche: null,
    style: null,
    language: null,
    country: null,
    budgetMaxCents: null,
    format: null,
    semanticQuery: "",
  });
  assert.deepEqual(nulls, rules);
});

test("keyword helpers", () => {
  const kws = searchKeywords("cinematic wedding teaser video");
  assert.deepEqual(kws, ["cinematic", "wedding", "teaser"]);
  assert.equal(
    keywordScore(kws, "Beach ceremony highlight teaser · Weddings · Cinematic"),
    3,
  );
  assert.equal(keywordScore(kws, "Gaming montage"), 0);
  assert.equal(keywordScore([], "anything"), 0);
});
