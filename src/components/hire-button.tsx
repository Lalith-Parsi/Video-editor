"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { loginHref } from "@/components/save-button";
import { HireSheet } from "@/components/hire-sheet";

export type HireButtonProps = {
  editor: {
    userId: string;
    handle: string;
    name: string;
    rateMinCents: number | null;
    /** Preselects the discipline in the hire form. */
    primaryDiscipline?: string | null;
    /** IANA time zone, shown as a hint next to the deadline. */
    timezone?: string | null;
    /** Agencies get the project form (scope, services, budget range, timeline). Default creator. */
    kind?: "creator" | "agency";
    /** Agencies: top of their typical project range, shown in the form. */
    budgetMaxCents?: number | null;
  };
  signedIn: boolean;
  isSelf?: boolean;
  className?: string;
  /** Whether Claude is configured (shows "Help me write this"). Omit to let the sheet ask. */
  claudeEnabled?: boolean;
};

export function HireButton({
  editor,
  signedIn,
  isSelf = false,
  className,
  claudeEnabled,
}: HireButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // Remount the sheet each time it opens so a sent form starts fresh.
  const [session, setSession] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);

  if (isSelf) return null;

  const firstName = editor.name.split(" ")[0] || `@${editor.handle}`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          if (!signedIn) {
            router.push(loginHref());
            return;
          }
          setSession((s) => s + 1);
          setOpen(true);
        }}
        className={
          className ??
          "flex min-h-11 items-center justify-center rounded-lg bg-accent px-5 font-bold text-on-accent hover:brightness-110"
        }
      >
        {editor.kind === "agency" ? (
          <>
            Hire agency<span className="sr-only">: {editor.name}</span>
          </>
        ) : (
          <>Hire {firstName}</>
        )}
      </button>
      {open && (
        <HireSheet
          key={session}
          editor={editor}
          claudeEnabled={claudeEnabled}
          onClose={() => {
            setOpen(false);
            buttonRef.current?.focus();
          }}
        />
      )}
    </>
  );
}
