// INTERFACE STUB - the AI UI agent replaces the body. Async server component; render it inside <Suspense>.
import type { TalentKind } from "@/lib/agencies";

export type RecommendedTalentProps = {
  /** limit results to creators or agencies; omit for both (labelled) */
  kind?: TalentKind;
  limit?: number;
  title?: string;
  /** "row" = horizontal strip (Explore), "grid" = full page */
  layout?: "row" | "grid";
};

export async function RecommendedTalent(props: RecommendedTalentProps) {
  void props;
  return null;
}
