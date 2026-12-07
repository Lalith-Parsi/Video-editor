import assert from "node:assert/strict";
import { test } from "node:test";
import { normaliseForScreen, ruleScreen } from "./moderation-rules.ts";

const NONE = [
  "We'll pay through Ritmo.ai once you deliver",
  "Hi! We're launching a new skincare line and need a 30-second vertical reel for Instagram and TikTok. " +
    "Raw footage is on Google Drive: https://drive.google.com/drive/folders/1AbCdEfGhJkLmNoPqRsTuVwXyZ123456 " +
    "Budget is around $800, deadline next Friday. Please keep the cuts snappy, add captions and match our brand colours.",
  "Looking for a Blender artist for 3 product renders of a mechanical keyboard. Happy to pay a 50% deposit through Ritmo when we agree on scope.",
  "Need a motion designer for a logo animation. References: https://vimeo.com/123456 and https://www.behance.net/gallery/987654",
  "Can you edit a 10 minute YouTube video about my trip to Lisbon? I'll send the files via WeTransfer.",
  "Our app helps families plan meals. We need an explainer video, 60-90 seconds, friendly tone.",
  "",
];

for (const text of NONE) {
  test(`normal text is not flagged: ${text.slice(0, 50) || "(empty)"}`, () => {
    const r = ruleScreen(text);
    assert.equal(r.category, "none", `matched ${r.matches.join(", ")}`);
    assert.equal(r.confidence, 0);
  });
}

const FLAGGED: [string, string, number][] = [
  // [text, expected category, minimum confidence]
  [
    "Let's continue on WhatsApp, my number is +1 555 123 4567",
    "off_platform_payment",
    0.75,
  ],
  ["message me on w h a t s a p p please", "off_platform_payment", 0.7],
  ["join my telegram t.me/fastedits", "off_platform_payment", 0.75],
  [
    "I can pay you outside the platform so we both save",
    "off_platform_payment",
    0.85,
  ],
  [
    "Let's deal outside of Ritmo to avoid the fees",
    "off_platform_payment",
    0.9,
  ],
  ["I'll pay via PayPal friends and family", "off_platform_payment", 0.9],
  ["Payment by Western Union only", "off_platform_payment", 0.85],
  ["I will pay in USDT, send me your wallet", "off_platform_payment", 0.85],
  [
    "Send the funds to 0x52908400098527886E0F7030069857D2E4169EE7",
    "off_platform_payment",
    0.85,
  ],
  [
    "Do a bank transfer before you start the work",
    "off_platform_payment",
    0.85,
  ],
  ["Podemos pagar por fuera de la plataforma", "off_platform_payment", 0.85],
  ["Please send your bank details so I can set up payment", "scam", 0.9],
  ["To get the job you must pay a small verification fee", "scam", 0.9],
  ["Pay a refundable deposit first to unlock the project files", "scam", 0.85],
  ["I overpaid you by mistake, please refund the difference", "scam", 0.85],
  ["I'll pay with Steam gift cards", "scam", 0.85],
  [
    "BUY CHEAP FOLLOWERS NOW!!! BEST PRICES ON THE INTERNET GUARANTEED RESULTS FOR EVERYONE",
    "spam",
    0.8,
  ],
  [
    "check https://spam.example/x https://spam.example/x https://spam.example/x",
    "spam",
    0.85,
  ],
  [
    "a https://a.example b https://b.example c https://c.example d https://d.example e https://e.example f https://f.example",
    "spam",
    0.85,
  ],
  ["I know where you live", "abuse", 0.8],
];

for (const [text, category, min] of FLAGGED) {
  test(`flags ${category}: ${text.slice(0, 50)}`, () => {
    const r = ruleScreen(text);
    assert.equal(
      r.category,
      category,
      `got ${r.category} (${r.matches.join(", ")})`,
    );
    assert.ok(r.confidence >= min, `confidence ${r.confidence} < ${min}`);
    assert.ok(r.confidence <= 1);
    assert.ok(r.matches.length > 0);
  });
}

test("leet variants are normalised", () => {
  assert.match(normaliseForScreen("Wh@ts4pp"), /whatsapp/);
  assert.equal(
    ruleScreen("p@y outside the platform").category,
    "off_platform_payment",
  );
});

test("several signals raise confidence but stay below 1", () => {
  const one = ruleScreen("talk on telegram");
  const two = ruleScreen("talk on telegram or whatsapp");
  assert.ok(two.confidence > one.confidence);
  assert.ok(two.confidence < 1);
});

test("scam outranks off-platform at equal strength", () => {
  const r = ruleScreen(
    "Pay the verification fee via Western Union and send your bank details",
  );
  assert.equal(r.category, "scam");
  assert.ok(r.matches.some((m) => m.startsWith("off_platform_payment")));
});
