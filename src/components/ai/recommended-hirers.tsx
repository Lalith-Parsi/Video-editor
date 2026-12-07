// Async server component: render it inside <Suspense>.
import { Avatar } from "@/components/avatar";
import { isTalentRole } from "@/lib/agencies";
import { recommendHirers, type HirerMatch } from "@/lib/ai/match";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  PinIcon,
  ReasonSourceCaption,
  SectionHeading,
  SparkIcon,
  formatBudgetRange,
  trimText,
} from "./match-ui";

export type RecommendedHirersProps = { limit?: number; title?: string };

export async function RecommendedHirers({
  limit = 6,
  title = "Hirers looking for work like yours",
}: RecommendedHirersProps) {
  const viewer = await getViewer();
  if (!viewer || !isTalentRole(viewer.profile?.role) || !viewer.editorHandle)
    return null;

  const supabase = await createClient();
  const recs = await recommendHirers(supabase, viewer.user.id, { limit });
  if (recs.items.length === 0) return null;

  const headingId = `rec-hirers-${limit}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <SectionHeading id={headingId} title={title} />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {recs.items.map((h) => (
          <li key={h.hirerId}>
            <HirerCard hirer={h} />
          </li>
        ))}
      </ul>
      <ReasonSourceCaption source={recs.reasonSource} />
    </section>
  );
}

function HirerCard({ hirer: h }: { hirer: HirerMatch }) {
  const budget = formatBudgetRange(h.budgetMinCents, h.budgetMaxCents);
  return (
    <article className="flex h-full flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <Avatar name={h.name} fallback="H" url={h.avatarUrl} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {h.name}
            {h.company && (
              <span className="font-normal text-text-muted">
                {" "}
                · {h.company}
              </span>
            )}
          </p>
          {h.location && (
            <p className="flex items-center gap-1 text-xs text-text-muted">
              <PinIcon />
              <span className="truncate">{h.location}</span>
            </p>
          )}
        </div>
      </div>

      <p className="text-sm">
        <span className="text-text-muted">Looking for: </span>
        {trimText(h.description, 160)}
      </p>

      {budget && (
        <p className="text-xs text-text-muted">
          Budget <span className="font-semibold text-text">{budget}</span>
        </p>
      )}

      <p className="mt-auto flex gap-1.5 text-sm">
        <span className="mt-0.5 text-accent">
          <SparkIcon />
        </span>
        <span className="line-clamp-3">{h.reason}</span>
      </p>
    </article>
  );
}
