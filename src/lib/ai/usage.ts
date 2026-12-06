import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export const AI_CALLS_PER_HOUR = Number(process.env.AI_CALLS_PER_HOUR ?? 30);

/** True when the user has made fewer than AI_CALLS_PER_HOUR Claude calls in the last hour. */
export async function withinRateLimit(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<boolean> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("ai_calls")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  return (count ?? 0) < AI_CALLS_PER_HOUR;
}

export async function logAiCall(
  supabase: SupabaseClient<Database>,
  entry: {
    userId: string;
    feature: string;
    model?: string;
    inputTokens?: number | null;
    outputTokens?: number | null;
    durationMs: number;
    ok: boolean;
    error?: string;
  },
): Promise<void> {
  await supabase.from("ai_calls").insert({
    user_id: entry.userId,
    feature: entry.feature,
    model: entry.model ?? null,
    input_tokens: entry.inputTokens ?? null,
    output_tokens: entry.outputTokens ?? null,
    duration_ms: entry.durationMs,
    ok: entry.ok,
    error: entry.error?.slice(0, 300) ?? null,
  });
}
