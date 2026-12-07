import assert from "node:assert/strict";
import { test } from "node:test";
import {
  rankCandidates,
  ruleBasedReason,
  sharedTopics,
  type RankCandidate,
} from "./rank.ts";

const base: Omit<RankCandidate, "id" | "similarity" | "disciplines"> = {
  rateMinCents: 10000,
  availability: "available",
  utcOffsetMinutes: 0,
  reelCount: 2,
  isDemo: false,
};

const candidates: RankCandidate[] = [
  { ...base, id: "video", similarity: 0.42, disciplines: ["video_editor"] },
  {
    ...base,
    id: "blender",
    similarity: 0.4,
    disciplines: ["blender_artist", "3d_artist"],
  },
  {
    ...base,
    id: "threeD",
    similarity: 0.38,
    disciplines: ["3d_artist", "blender_artist"],
  },
  {
    ...base,
    id: "booked",
    similarity: 0.5,
    disciplines: ["blender_artist"],
    availability: "booked",
  },
  {
    ...base,
    id: "demo",
    similarity: 0.9,
    disciplines: ["blender_artist"],
    isDemo: true,
  },
  {
    ...base,
    id: "pricey",
    similarity: 0.41,
    disciplines: ["3d_artist"],
    rateMinCents: 90000,
  },
];

test("discipline overlap outranks slightly higher raw similarity", () => {
  const ranked = rankCandidates(
    candidates,
    {
      wantedDisciplines: ["blender_artist", "3d_artist"],
      budgetMaxCents: 50000,
      viewerUtcOffsetMinutes: 60,
      includeDemo: false,
    },
    10,
  );
  const ids = ranked.map((r) => r.id);
  assert.deepEqual(ids.slice(0, 2), ["blender", "threeD"]);
  assert.ok(
    ids.indexOf("video") > ids.indexOf("threeD"),
    "video editor ranks below 3D/Blender creators",
  );
  assert.ok(
    ids.indexOf("booked") > ids.indexOf("threeD"),
    "fully booked creators are pushed down",
  );
  assert.ok(
    ids.indexOf("pricey") > ids.indexOf("threeD"),
    "over-budget creators are pushed down",
  );
});

test("demo accounts are excluded unless includeDemo", () => {
  const ctx = {
    wantedDisciplines: ["blender_artist"],
    budgetMaxCents: null,
    viewerUtcOffsetMinutes: null,
  };
  assert.ok(
    !rankCandidates(candidates, { ...ctx, includeDemo: false }, 10).some(
      (r) => r.id === "demo",
    ),
  );
  assert.equal(
    rankCandidates(candidates, { ...ctx, includeDemo: true }, 10)[0].id,
    "demo",
  );
});

test("limit and deterministic order", () => {
  const ctx = {
    wantedDisciplines: [],
    budgetMaxCents: null,
    viewerUtcOffsetMinutes: null,
    includeDemo: true,
  };
  const a = rankCandidates(candidates, ctx, 3).map((r) => r.id);
  const b = rankCandidates([...candidates].reverse(), ctx, 3).map((r) => r.id);
  assert.equal(a.length, 3);
  assert.deepEqual(a, b);
});

test("rule-based reasons read naturally", () => {
  const [top] = rankCandidates(
    [{ ...candidates[1], sharedTopics: ["Product renders"] }],
    {
      wantedDisciplines: ["blender_artist"],
      budgetMaxCents: 50000,
      viewerUtcOffsetMinutes: 0,
      includeDemo: false,
    },
  );
  assert.equal(
    ruleBasedReason(top),
    "Blender artist · Shares Product renders · Within your budget",
  );
  assert.deepEqual(
    sharedTopics("Blender product renders for sneakers", [
      "Product renders",
      "Weddings",
      "Blender",
    ]),
    ["Product renders", "Blender"],
  );
});

test("infers the most specific discipline from free text", async () => {
  const { inferDisciplines } = await import("./rank.ts");
  assert.deepEqual(
    inferDisciplines("Blender product animations for a sneaker brand"),
    ["blender_artist", "3d_artist"],
  );
  assert.deepEqual(inferDisciplines("Explainer animation for our app"), [
    "motion_designer",
  ]);
  assert.deepEqual(inferDisciplines("Weekly YouTube edits"), ["video_editor"]);
  assert.deepEqual(inferDisciplines("Something nice"), []);
});
