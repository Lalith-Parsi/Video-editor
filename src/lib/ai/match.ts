import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { disciplineLabel } from "@/lib/disciplines";
import { serviceLabel, type TalentKind } from "@/lib/agencies";
import { countryName, formatLocation } from "@/lib/geo";
import { formatUsd } from "@/lib/format";
import type { Database } from "@/lib/supabase/database.types";
import { contentHash, embedText, toPgVector } from "./embeddings";
import { explainMatches } from "./features/match-explanations";
import { creatorEmbeddingText, hirerNeedsEmbeddingText } from "./profile-text";
import {
  rankCandidates,
  ruleBasedReason,
  sharedTopics,
  type RankCandidate,
} from "./rank";

type Client = SupabaseClient<Database>;

/** Demo accounts are matched in development so the seed data is useful; never in production. */
export const includeDemo = () =>
  process.env.AI_INCLUDE_DEMO
    ? process.env.AI_INCLUDE_DEMO === "true"
    : process.env.NODE_ENV !== "production";

/** Minutes east of UTC for an IANA zone right now (null if unknown). */
export function utcOffsetMinutes(
  timeZone: string | null | undefined,
  at = new Date(),
): number | null {
  if (!timeZone) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longOffset",
    })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value;
    const m = parts?.match(/GMT([+-])(\d{2}):?(\d{2})?/);
    if (!m) return 0;
    return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Embedding writers (call after a profile / needs / request is saved; never throw)
// ---------------------------------------------------------------------------

export async function refreshTalentEmbedding(
  supabase: Client,
  userId: string,
): Promise<boolean> {
  try {
    const { data: ep } = await supabase
      .from("editor_profiles")
      .select(
        "user_id, kind, headline, bio, niches, styles, tools, languages, services, rate_min_cents, primary_discipline, secondary_disciplines, profiles!editor_profiles_user_id_fkey(name, city, country)",
      )
      .eq("user_id", userId)
      .maybeSingle();
    if (!ep) return false;
    const { data: reels } = await supabase
      .from("reels")
      .select("title, niche, style")
      .eq("editor_id", userId)
      .eq("status", "live")
      .limit(8);

    const text = [
      ep.kind === "agency"
        ? `Full-service agency${ep.profiles?.name ? ` ${ep.profiles.name}` : ""}.`
        : null,
      ep.services.length
        ? `Services: ${ep.services.map(serviceLabel).join(", ")}.`
        : null,
      creatorEmbeddingText({
        primaryDiscipline: ep.primary_discipline,
        secondaryDisciplines: ep.secondary_disciplines,
        headline: ep.headline,
        bio: ep.bio,
        niches: ep.niches,
        styles: ep.styles,
        tools: ep.tools,
        languages: ep.languages,
        city: ep.profiles?.city,
        country: ep.profiles?.country,
        rateMinCents: ep.rate_min_cents,
        reelTitles: (reels ?? []).map((r) =>
          [r.title, r.niche, r.style].filter(Boolean).join(" - "),
        ),
      }),
    ]
      .filter(Boolean)
      .join(" ");

    const hash = contentHash(text);
    const { data: existing } = await supabase
      .from("creator_embeddings")
      .select("content_hash")
      .eq("user_id", userId)
      .maybeSingle();
    if (existing?.content_hash === hash) return true;

    const vector = await embedText(text);
    const { error } = await supabase.from("creator_embeddings").upsert({
      user_id: userId,
      embedding: toPgVector(vector),
      content_hash: hash,
      embedding_updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return true;
  } catch (error) {
    console.warn("[ai] could not refresh talent embedding", error);
    return false;
  }
}

export async function saveHirerNeeds(
  supabase: Client,
  hirerId: string,
  needs: {
    description: string;
    disciplines: string[];
    talentKind: TalentKind | "any";
    budgetMinCents: number | null;
    budgetMaxCents: number | null;
    shareWithCreators: boolean;
  },
): Promise<{ ok: boolean; error?: string }> {
  let embedding: string | null = null;
  let hash: string | null = null;
  try {
    const text = hirerNeedsEmbeddingText(needs);
    hash = contentHash(text);
    embedding = toPgVector(await embedText(text));
  } catch (error) {
    console.warn(
      "[ai] could not embed hirer needs; saving without embedding",
      error,
    );
  }
  const { error } = await supabase.from("hirer_needs").upsert({
    hirer_id: hirerId,
    description: needs.description,
    disciplines: needs.disciplines,
    talent_kind: needs.talentKind,
    budget_min_cents: needs.budgetMinCents,
    budget_max_cents: needs.budgetMaxCents,
    share_with_creators: needs.shareWithCreators,
    embedding,
    content_hash: hash,
    embedding_updated_at: embedding ? new Date().toISOString() : null,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function embedHireRequest(
  supabase: Client,
  requestId: string,
  text: string,
): Promise<void> {
  try {
    const vector = await embedText(text);
    await supabase
      .from("hire_request_embeddings")
      .insert({ request_id: requestId, embedding: toPgVector(vector) });
  } catch (error) {
    console.warn("[ai] could not embed hire request", error);
  }
}

// ---------------------------------------------------------------------------
// Recommendations
// ---------------------------------------------------------------------------

export type TalentMatch = {
  userId: string;
  kind: TalentKind;
  handle: string;
  name: string;
  avatarUrl: string | null;
  headline: string | null;
  primaryDiscipline: string | null;
  location: string | null;
  rateMinCents: number | null;
  budgetMinCents: number | null;
  budgetMaxCents: number | null;
  reelCount: number;
  isDemo: boolean;
  score: number;
  reason: string;
};

export type Recommendations<T> = {
  items: T[];
  reasonSource: "claude" | "cache" | "rules";
  /** why there are no items, when empty */
  emptyReason?: "no_needs" | "no_profile" | "no_matches";
};

/**
 * Talent (creators and/or agencies) for the signed-in hirer, based on their saved needs,
 * or on `query` (ad-hoc text) when given.
 */
export async function recommendTalent(
  supabase: Client,
  viewerId: string,
  opts: {
    limit?: number;
    kind?: TalentKind | null;
    query?: string;
    viewerTimezone?: string | null;
  } = {},
): Promise<Recommendations<TalentMatch>> {
  const limit = opts.limit ?? 6;
  const { data: needs } = await supabase
    .from("hirer_needs")
    .select("description, disciplines, budget_max_cents, talent_kind")
    .eq("hirer_id", viewerId)
    .maybeSingle();

  const requestText = opts.query?.trim() || needs?.description;
  if (!requestText)
    return { items: [], reasonSource: "rules", emptyReason: "no_needs" };

  const kind =
    opts.kind ??
    (needs?.talent_kind === "creator" || needs?.talent_kind === "agency"
      ? needs.talent_kind
      : null);
  let queryVector: string | undefined;
  if (opts.query?.trim()) {
    try {
      queryVector = toPgVector(await embedText(opts.query.trim()));
    } catch (error) {
      console.warn("[ai] could not embed query", error);
      return { items: [], reasonSource: "rules", emptyReason: "no_matches" };
    }
  }

  const { data: hits, error } = await supabase.rpc("match_creators_for_me", {
    p_limit: 40,
    p_include_demo: includeDemo(),
    p_query: queryVector,
    p_kind: kind ?? undefined,
  });
  if (error || !hits?.length) {
    if (error) console.warn("[ai] match_creators_for_me failed", error.message);
    return { items: [], reasonSource: "rules", emptyReason: "no_matches" };
  }

  const ids = hits.map((h) => h.user_id);
  const [{ data: profiles }, { data: reelRows }] = await Promise.all([
    supabase
      .from("editor_profiles")
      .select(
        "user_id, kind, handle, headline, niches, styles, tools, services, rate_min_cents, budget_min_cents, budget_max_cents, availability, primary_discipline, secondary_disciplines, profiles!editor_profiles_user_id_fkey(name, avatar_url, city, country, timezone, is_demo)",
      )
      .in("user_id", ids),
    supabase
      .from("reels")
      .select("editor_id")
      .in("editor_id", ids)
      .eq("status", "live"),
  ]);
  const reelCounts = new Map<string, number>();
  for (const r of reelRows ?? [])
    reelCounts.set(r.editor_id, (reelCounts.get(r.editor_id) ?? 0) + 1);
  const byId = new Map((profiles ?? []).map((p) => [p.user_id, p]));

  const viewerOffset = utcOffsetMinutes(opts.viewerTimezone);
  const candidates: RankCandidate[] = hits.flatMap((h) => {
    const p = byId.get(h.user_id);
    if (!p) return [];
    const topics = [
      ...p.niches,
      ...p.styles,
      ...p.tools,
      ...p.services.map(serviceLabel),
    ];
    return [
      {
        id: p.user_id,
        similarity: h.similarity,
        disciplines: [p.primary_discipline, ...p.secondary_disciplines],
        rateMinCents:
          p.kind === "agency" ? p.budget_min_cents : p.rate_min_cents,
        availability: p.availability,
        utcOffsetMinutes: utcOffsetMinutes(p.profiles?.timezone),
        reelCount: reelCounts.get(p.user_id) ?? 0,
        isDemo: p.profiles?.is_demo ?? false,
        sharedTopics: sharedTopics(requestText, topics),
      },
    ];
  });

  const ranked = rankCandidates(
    candidates,
    {
      wantedDisciplines: needs?.disciplines ?? [],
      budgetMaxCents: needs?.budget_max_cents ?? null,
      viewerUtcOffsetMinutes: viewerOffset,
      includeDemo: includeDemo(),
    },
    limit,
  );

  const items = ranked.map((m) => {
    const p = byId.get(m.id)!;
    return {
      userId: p.user_id,
      kind: p.kind as TalentKind,
      handle: p.handle,
      name: p.profiles?.name ?? `@${p.handle}`,
      avatarUrl: p.profiles?.avatar_url ?? null,
      headline: p.headline,
      primaryDiscipline: p.primary_discipline,
      location: formatLocation({
        city: p.profiles?.city,
        country: p.profiles?.country,
      }),
      rateMinCents: p.rate_min_cents,
      budgetMinCents: p.budget_min_cents,
      budgetMaxCents: p.budget_max_cents,
      reelCount: m.reelCount,
      isDemo: m.isDemo,
      score: m.score,
      reason: ruleBasedReason(m),
      summary: [
        p.kind === "agency" ? "Agency" : disciplineLabel(p.primary_discipline),
        p.headline,
        [...p.niches, ...p.styles].slice(0, 4).join(", "),
        p.services.length
          ? `Services: ${p.services.map(serviceLabel).join(", ")}`
          : null,
        p.kind === "agency"
          ? p.budget_min_cents != null
            ? `Projects from ${formatUsd(p.budget_min_cents)}`
            : null
          : p.rate_min_cents != null
            ? `From ${formatUsd(p.rate_min_cents)}`
            : null,
        p.availability,
        countryName(p.profiles?.country),
        `${m.reelCount} reels`,
      ]
        .filter(Boolean)
        .join(" · "),
    };
  });

  const explained = await explainMatches(
    supabase,
    viewerId,
    requestText,
    items.map((i) => ({
      id: i.userId,
      summary: i.summary,
      fallback: i.reason,
    })),
  );

  return {
    items: items.map(({ summary: _summary, ...i }) => ({
      ...i,
      reason: explained.reasons[i.userId] ?? i.reason,
    })),
    reasonSource: explained.source,
  };
}

export type HirerMatch = {
  hirerId: string;
  name: string;
  company: string | null;
  avatarUrl: string | null;
  location: string | null;
  description: string;
  disciplines: string[];
  budgetMinCents: number | null;
  budgetMaxCents: number | null;
  isDemo: boolean;
  score: number;
  reason: string;
};

/** Hirers whose shared needs fit the signed-in creator or agency. */
export async function recommendHirers(
  supabase: Client,
  viewerId: string,
  opts: { limit?: number } = {},
): Promise<Recommendations<HirerMatch>> {
  const limit = opts.limit ?? 6;
  const { data: me } = await supabase
    .from("editor_profiles")
    .select(
      "headline, kind, primary_discipline, secondary_disciplines, rate_min_cents, budget_min_cents, niches, styles, tools, services",
    )
    .eq("user_id", viewerId)
    .maybeSingle();
  if (!me)
    return { items: [], reasonSource: "rules", emptyReason: "no_profile" };

  await refreshTalentEmbedding(supabase, viewerId); // cheap when unchanged

  const { data: hits, error } = await supabase.rpc("match_hirers_for_me", {
    p_limit: 30,
    p_include_demo: includeDemo(),
  });
  if (error || !hits?.length) {
    if (error) console.warn("[ai] match_hirers_for_me failed", error.message);
    return { items: [], reasonSource: "rules", emptyReason: "no_matches" };
  }

  const { data: hirers } = await supabase
    .from("profiles")
    .select("id, name, company, avatar_url, city, country, is_demo")
    .in(
      "id",
      hits.map((h) => h.hirer_id),
    );
  const byId = new Map((hirers ?? []).map((h) => [h.id, h]));
  const myDisciplines = new Set([
    me.primary_discipline,
    ...me.secondary_disciplines,
  ]);
  const myTopics = [
    ...me.niches,
    ...me.styles,
    ...me.tools,
    ...me.services.map(serviceLabel),
  ];
  const myPrice =
    me.kind === "agency" ? me.budget_min_cents : me.rate_min_cents;

  const scored = hits
    .map((h) => {
      const p = byId.get(h.hirer_id);
      const reasons: string[] = [];
      let score = h.similarity;
      const overlap = (h.disciplines ?? []).find((d) => myDisciplines.has(d));
      if (overlap) {
        score += 0.2;
        reasons.push(
          `Looking for a ${(disciplineLabel(overlap) ?? overlap).toLowerCase()}`,
        );
      }
      const topics = sharedTopics(h.description, myTopics);
      if (topics.length)
        reasons.push(`Mentions ${topics.slice(0, 2).join(", ")}`);
      if (h.budget_max_cents != null && myPrice != null) {
        if (myPrice <= h.budget_max_cents) {
          score += 0.1;
          reasons.push("Budget fits your rate");
        } else score -= 0.15;
      }
      return {
        hirerId: h.hirer_id,
        name: p?.name ?? "A Ritmo.ai hirer",
        company: p?.company ?? null,
        avatarUrl: p?.avatar_url ?? null,
        location: formatLocation({ city: p?.city, country: p?.country }),
        description: h.description,
        disciplines: h.disciplines ?? [],
        budgetMinCents: h.budget_min_cents,
        budgetMaxCents: h.budget_max_cents,
        isDemo: p?.is_demo ?? false,
        score,
        reason: reasons.slice(0, 3).join(" · ") || "Related to the work you do",
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const myText = [
    disciplineLabel(me.primary_discipline),
    me.headline,
    myTopics.slice(0, 6).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
  const explained = await explainMatches(
    supabase,
    viewerId,
    `A ${me.kind === "agency" ? "full-service agency" : "creator"} (${myText}) looking for clients. Explain why each hirer's project suits them.`,
    scored.map((s) => ({
      id: s.hirerId,
      summary: [
        s.company ? `${s.name} · ${s.company}` : s.name,
        `Wants: ${s.description.slice(0, 300)}`,
        s.budgetMaxCents != null
          ? `Budget up to ${formatUsd(s.budgetMaxCents)}`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
      fallback: s.reason,
    })),
  );

  return {
    items: scored.map((s) => ({
      ...s,
      reason: explained.reasons[s.hirerId] ?? s.reason,
    })),
    reasonSource: explained.source,
  };
}
