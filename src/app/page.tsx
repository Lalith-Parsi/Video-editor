export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <section className="w-full max-w-xl rounded-xl border border-border bg-surface p-10">
        <span className="inline-block rounded-pill bg-accent px-3 py-1 text-xs font-semibold text-on-accent">
          Sprint 0
        </span>
        <h1 className="mt-6 font-display text-4xl font-bold tracking-tight">
          Video editor marketplace
        </h1>
        <p className="mt-3 text-text-muted">
          A reel-first hiring marketplace for video editors. Nothing to see
          here yet — this page is a placeholder while the foundations go in.
        </p>
        <div className="mt-8 flex gap-3 text-sm">
          <span className="rounded-md border border-border px-3 py-2 text-success">
            ● Build ready
          </span>
          <span className="rounded-md border border-border px-3 py-2 text-text-muted">
            Design tokens loaded
          </span>
        </div>
      </section>
    </main>
  );
}
