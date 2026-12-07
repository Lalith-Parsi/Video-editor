import Link from "next/link";

export type NavLinksProps = {
  role: "editor" | "hirer" | "admin" | "agency" | null | undefined;
  hasEditorProfile: boolean;
  signedIn: boolean;
};

const linkClass =
  "flex min-h-11 items-center rounded-pill px-3 text-text-muted hover:text-text";

/** Primary navigation links. Server-safe (no hooks), so it can render inside the site header. */
export function NavLinks({ role, hasEditorProfile, signedIn }: NavLinksProps) {
  const links: { href: string; label: string }[] = [
    { href: "/explore", label: "Explore" },
  ];
  if (signedIn) {
    links.push(
      { href: "/saved", label: "Saved" },
      { href: "/requests", label: "Requests" },
    );
    if ((role === "editor" || role === "agency") && hasEditorProfile) {
      links.push(
        { href: "/studio/reels", label: "Studio" },
        { href: "/studio/requests", label: "Inbox" },
      );
    }
  }

  const showHire = !signedIn || role === "hirer";

  return (
    <>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={linkClass}>
          {l.label}
        </Link>
      ))}
      {showHire && (
        <Link
          href="/hire"
          className="mx-1 flex min-h-11 items-center rounded-pill bg-accent px-4 font-bold text-on-accent hover:brightness-110"
        >
          Hire
        </Link>
      )}
    </>
  );
}
