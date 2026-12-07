import type { Metadata } from "next";
import { chooseTalentKind } from "./actions";

export const metadata: Metadata = {
  title: "Hire creative talent",
  description:
    "Hire an individual creator (editor, animator, illustrator, 3D artist) or a full-service agency that takes your project end to end.",
};

const OPTIONS = [
  {
    kind: "creator",
    title: "An individual creator",
    body: "A video editor, motion designer or animator, illustrator, or 3D / Blender artist for a focused piece of work.",
    points: ["Pick from their reels", "Direct, one-to-one", "Fast turnaround"],
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
      </svg>
    ),
  },
  {
    kind: "agency",
    title: "A full-service agency",
    body: "An end-to-end team: strategy, scripting, shooting, editing, motion and delivery, managed for you.",
    points: [
      "One team, whole project",
      "Shooting to delivery",
      "Bigger budgets & scope",
    ],
    icon: (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="9" cy="8" r="3.5" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
        <path d="M15.5 14.2c3.3-.4 6 1.6 6 5" />
      </svg>
    ),
  },
] as const;

export default function HirePage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Who do you want to hire?
      </h1>
      <p className="mt-2 max-w-xl text-text-muted">
        Browse reels from individual creators, or find an agency that takes the
        whole project off your plate. You can switch any time.
      </p>

      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <li key={o.kind}>
            <form action={chooseTalentKind} className="h-full">
              <input type="hidden" name="kind" value={o.kind} />
              <button
                type="submit"
                className="group flex h-full min-h-64 w-full flex-col gap-4 rounded-xl border border-border bg-surface p-6 text-left transition-colors hover:border-accent focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-pill bg-accent text-on-accent">
                  {o.icon}
                </span>
                <span className="flex flex-col gap-2">
                  <span className="font-display text-2xl font-bold tracking-tight">
                    {o.title}
                  </span>
                  <span className="text-text-muted">{o.body}</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {o.points.map((p) => (
                    <span
                      key={p}
                      className="rounded-pill border border-border px-3 py-1 text-xs font-semibold text-text-muted"
                    >
                      {p}
                    </span>
                  ))}
                </span>
                <span className="mt-auto flex items-center gap-2 font-bold text-accent">
                  {o.kind === "creator" ? "Browse creators" : "Browse agencies"}
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="transition-transform group-hover:translate-x-0.5"
                  >
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
