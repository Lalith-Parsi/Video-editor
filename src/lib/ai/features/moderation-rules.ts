/**
 * Rule-based trust & safety screen for user-written text (hire requests, profiles, reel titles,
 * messages). Pure and dependency-free so it runs without Claude and is unit-tested.
 * Conservative by design: it flags for human review; nothing here deletes or blocks on its own.
 */

export type ModerationCategory =
  "spam" | "scam" | "off_platform_payment" | "abuse" | "none";

export type RuleScreenResult = {
  category: ModerationCategory;
  /** 0–1; 0 when category is "none" */
  confidence: number;
  /** labels of every rule that matched, e.g. "off_platform_payment: WhatsApp" */
  matches: string[];
};

type FlagCategory = Exclude<ModerationCategory, "none">;

type Rule = {
  category: FlagCategory;
  label: string;
  confidence: number;
  /** tested against the lower-cased text, with and without leet normalisation */
  pattern?: RegExp;
  /** tested against the text with everything but a–z / 0–9 removed (catches "w h a t s a p p") */
  squashed?: RegExp;
  /** tested against the original text minus links (case-sensitive things such as wallet addresses) */
  raw?: RegExp;
};

const PLATFORM = String.raw`(?:ritmo(?:\.ai)?|the (?:platform|site|website|app)|this (?:platform|site|website|app))`;

const RULES: Rule[] = [
  // --- off-platform payment / contact -------------------------------------------------------
  {
    category: "off_platform_payment",
    label: "WhatsApp",
    confidence: 0.75,
    squashed: /whatsapp|whatsap|watsapp|whatapp|whtsapp/,
    pattern: /\bwa\.me\/|\bwhats ?app\b/,
  },
  {
    category: "off_platform_payment",
    label: "Telegram",
    confidence: 0.75,
    squashed: /telegram|telegarm/,
    pattern: /\bt\.me\//,
  },
  {
    category: "off_platform_payment",
    label: "pay or talk outside the platform",
    confidence: 0.92,
    pattern: new RegExp(
      String.raw`\b(?:pay(?:ment|ing)?|paid|deal|work|talk|chat|contact|continue|move (?:this|it))\b[^.!?\n]{0,30}\b(?:outside|off|away from)\s+(?:of\s+)?${PLATFORM}`,
    ),
  },
  {
    category: "off_platform_payment",
    label: "pay outside",
    confidence: 0.88,
    pattern:
      /\bpay(?:ment)?\s+(?:you\s+|me\s+)?(?:directly\s+)?outside\b|\b(?:avoid|skip|save on|dodge)\s+(?:the\s+)?(?:platform\s+|ritmo\s+|site\s+|service\s+)?fees?\b/,
  },
  {
    category: "off_platform_payment",
    label: "pay outside the platform (es/pt)",
    confidence: 0.9,
    pattern:
      /\b(?:fuera de la plataforma|por fuera de (?:la )?plataforma|fora da plataforma|por fora da plataforma)\b/,
  },
  {
    category: "off_platform_payment",
    label: "PayPal friends & family",
    confidence: 0.92,
    pattern:
      /\bpaypal\b[^.!?\n]{0,40}\b(?:friends?\s*(?:and|&|n)\s*family|f\s*&\s*f|f\s*n\s*f)\b|\b(?:friends?\s*(?:and|&)\s*family)\b[^.!?\n]{0,25}\bpaypal\b/,
  },
  {
    category: "off_platform_payment",
    label: "Western Union / MoneyGram",
    confidence: 0.9,
    squashed: /westernunion|moneygram/,
  },
  {
    category: "off_platform_payment",
    label: "crypto payment",
    confidence: 0.88,
    pattern:
      /\b(?:pay|paid|payment|send|transfer|accept)\b[^.!?\n]{0,30}\b(?:usdt|tether|btc|bitcoin|eth|ethereum|crypto|binance pay)\b|\b(?:usdt|btc|eth|crypto)\s+(?:wallet|address)\b/,
  },
  {
    category: "off_platform_payment",
    label: "crypto wallet address",
    confidence: 0.92,
    raw: /\b0x[a-fA-F0-9]{40}\b|\bbc1[a-z0-9]{25,59}\b|\bT[1-9A-HJ-NP-Za-km-z]{33}\b|\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/,
  },
  {
    category: "off_platform_payment",
    label: "bank transfer before work",
    confidence: 0.86,
    pattern:
      /\b(?:bank|wire)\s+transfer\b[^.!?\n]{0,40}\b(?:before|upfront|up front|in advance|first)\b|\b(?:before|upfront|up front|in advance|first)\b[^.!?\n]{0,30}\b(?:bank|wire)\s+transfer\b/,
  },
  {
    category: "off_platform_payment",
    label: "contact me off the platform",
    confidence: 0.7,
    pattern:
      /\b(?:email|e-mail|text|call|message|contact|reach|dm|ping|add)\s+me\s+(?:at|on|via)\s+(?:[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s().-]{7,}\d|skype|signal|wechat|snapchat|instagram|insta|discord|gmail)/,
  },

  // --- scams ----------------------------------------------------------------------------------
  {
    category: "scam",
    label: "asks for bank or card details",
    confidence: 0.92,
    pattern:
      /\b(?:send|give|share|provide|need|forward)\b[^.!?\n]{0,20}\b(?:your|ur)\s+(?:full\s+)?(?:bank(?:ing)?|account|card|credit card|debit card|iban|routing)\s*(?:details|info|information|number|no\.?|login|password|pin)\b/,
  },
  {
    category: "scam",
    label: "verification / registration fee",
    confidence: 0.92,
    pattern:
      /\b(?:verification|registration|activation|processing|application|onboarding|clearance|release|unlock)\s+fee\b/,
  },
  {
    category: "scam",
    label: "advance fee",
    confidence: 0.88,
    pattern:
      /\b(?:you\s+(?:must|have to|need to)\s+)?(?:pay|send|transfer)\s+(?:a\s+|the\s+|me\s+)?(?:small\s+|refundable\s+)?(?:fee|deposit)\b[^.!?\n]{0,40}\b(?:first|upfront|up front|before|in advance|to (?:start|unlock|receive|get|release))\b/,
  },
  {
    category: "scam",
    label: "overpayment refund",
    confidence: 0.9,
    pattern:
      /\b(?:refund|send back|return)\s+(?:me\s+)?the\s+(?:difference|extra|excess|overpayment)\b|\boverpa(?:id|yment)\b[^.!?\n]{0,40}\b(?:refund|send back|return)\b/,
  },
  {
    category: "scam",
    label: "gift card payment",
    confidence: 0.9,
    pattern:
      /\b(?:itunes|apple|google play|steam|amazon|ebay|razer)\s+(?:gift\s+)?cards?\b|\bgift\s*cards?\b[^.!?\n]{0,30}\b(?:pay|payment|send|buy|code)\b|\b(?:pay|payment|send|buy)\b[^.!?\n]{0,30}\bgift\s*cards?\b/,
  },
  {
    category: "scam",
    label: "asks for identity documents",
    confidence: 0.85,
    pattern:
      /\b(?:send|share|provide|need)\b[^.!?\n]{0,20}\b(?:your\s+)?(?:ssn|social security number|passport (?:copy|scan|photo)|id (?:copy|scan))\b/,
  },

  // --- spam phrases (counts of links / shouting are handled below) ---------------------------
  {
    category: "spam",
    label: "spam phrase",
    confidence: 0.8,
    pattern:
      /\b(?:buy (?:real |cheap )?(?:followers|likes|views|subscribers)|cheap (?:followers|likes|views)|100% guaranteed|click (?:here|the link) (?:now|to)|make money (?:fast|online|from home)|earn \$?\d[\d,]* (?:per|a|every) (?:day|hour|week)|work from home and earn|get rich quick|limited time offer|act now|risk[- ]free investment|double your (?:money|investment)|seo services|guaranteed (?:viral|ranking|followers))\b/,
  },

  // --- abuse: short, conservative list ----------------------------------------------------------
  {
    category: "abuse",
    label: "threat",
    confidence: 0.85,
    pattern:
      /\b(?:i(?:'ll| will| am going to|'m going to|m gonna| gonna)\s+(?:kill|hurt|find|destroy)\s+you|kill\s+yourself|kys|i know where you live|you(?:'d| had)? better watch your back)\b/,
  },
  {
    category: "abuse",
    label: "slur",
    confidence: 0.8,
    pattern:
      /\b(?:n[i1]gg(?:er|a)s?|f[a@]gg?[o0]ts?|retards?|tr[a@]nn(?:y|ies))\b/,
  },
];

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi;

/** Lower-case and undo the most common character swaps ("p@y", "wh4tsapp", "teIegram"). */
export function normaliseForScreen(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[​-‍﻿]/g, "")
    .replace(/@(?=[a-z])/g, "a")
    .replace(/\$(?=[a-z])/g, "s")
    .replace(/(?<=[a-z])[0](?=[a-z])/g, "o")
    .replace(/(?<=[a-z])[1|](?=[a-z])/g, "i")
    .replace(/(?<=[a-z])3(?=[a-z])/g, "e")
    .replace(/(?<=[a-z])4(?=[a-z])/g, "a")
    .replace(/\s+/g, " ");
}

function linkSignals(text: string): { label: string; confidence: number }[] {
  const urls = (text.match(URL_RE) ?? []).map((u) =>
    u.toLowerCase().replace(/[.,;:!?]+$/, ""),
  );
  const out: { label: string; confidence: number }[] = [];
  if (urls.length >= 6)
    out.push({ label: `${urls.length} links`, confidence: 0.88 });
  else if (urls.length >= 4)
    out.push({ label: `${urls.length} links`, confidence: 0.7 });

  const counts = new Map<string, number>();
  for (const u of urls) counts.set(u, (counts.get(u) ?? 0) + 1);
  const most = Math.max(0, ...counts.values());
  if (most >= 3)
    out.push({ label: `same link repeated ${most}×`, confidence: 0.88 });
  else if (most === 2 && urls.length >= 3)
    out.push({ label: "repeated link", confidence: 0.6 });
  return out;
}

function shouting(text: string): { label: string; confidence: number } | null {
  const withoutUrls = text.replace(URL_RE, " ");
  const letters = withoutUrls.match(/\p{L}/gu) ?? [];
  if (letters.length < 30) return null;
  const upper = letters.filter(
    (c) => c === c.toUpperCase() && c !== c.toLowerCase(),
  ).length;
  const ratio = upper / letters.length;
  if (ratio >= 0.85) return { label: "all-caps shouting", confidence: 0.72 };
  if (ratio >= 0.7) return { label: "mostly capitals", confidence: 0.55 };
  return null;
}

// When two categories score the same, the more harmful one wins.
const PRECEDENCE: FlagCategory[] = [
  "scam",
  "off_platform_payment",
  "abuse",
  "spam",
];

/** Screens text with keyword/regex rules. Returns the strongest category, or "none". */
export function ruleScreen(text: string): RuleScreenResult {
  if (!text || !text.trim())
    return { category: "none", confidence: 0, matches: [] };

  const lower = normaliseForScreen(text);
  const plain = text.toLowerCase().replace(/\s+/g, " ");
  const noLinks = text.replace(URL_RE, " ");
  const squashed = lower.replace(/[^a-z0-9]+/g, "");
  const hits: { category: FlagCategory; label: string; confidence: number }[] =
    [];

  for (const rule of RULES) {
    const hit =
      (rule.pattern
        ? rule.pattern.test(lower) || rule.pattern.test(plain)
        : false) ||
      (rule.squashed?.test(squashed) ?? false) ||
      (rule.raw?.test(noLinks) ?? false);
    if (hit)
      hits.push({
        category: rule.category,
        label: rule.label,
        confidence: rule.confidence,
      });
  }
  for (const s of linkSignals(text)) hits.push({ category: "spam", ...s });
  const caps = shouting(text);
  if (caps) hits.push({ category: "spam", ...caps });

  if (hits.length === 0)
    return { category: "none", confidence: 0, matches: [] };

  // Per category: the strongest rule, plus a little for each extra independent signal.
  const score = new Map<FlagCategory, number>();
  for (const category of PRECEDENCE) {
    const inCat = hits.filter((h) => h.category === category);
    if (inCat.length === 0) continue;
    const best = Math.max(...inCat.map((h) => h.confidence));
    score.set(category, Math.min(0.99, best + 0.05 * (inCat.length - 1)));
  }
  let category: FlagCategory = PRECEDENCE.find((c) => score.has(c))!;
  for (const c of PRECEDENCE) {
    if ((score.get(c) ?? -1) > score.get(category)!) category = c;
  }

  return {
    category,
    confidence: Math.round(score.get(category)! * 100) / 100,
    matches: hits.map((h) => `${h.category}: ${h.label}`),
  };
}
