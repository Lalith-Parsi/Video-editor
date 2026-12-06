import Link from "next/link";

export default function EditorNotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-3xl font-bold">
        No editor with that handle
      </h1>
      <p className="text-text-muted">
        Check the link, or the editor may have changed their handle.
      </p>
      <Link href="/" className="text-accent underline">
        Go home
      </Link>
    </main>
  );
}
