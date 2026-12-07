"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { sendHireRequest, type HireFormState } from "@/app/requests/actions";
import { aiAvailable, writeHireBrief } from "@/app/requests/ai-actions";
import {
  BriefPreview,
  composeBrief,
  composeScope,
  toDraft,
  type BriefDraft,
} from "@/app/requests/brief-preview";
import { PriceHint } from "@/components/price-hint";
import { AGENCY_SERVICES } from "@/lib/agencies";
import { DISCIPLINES, isDiscipline } from "@/lib/disciplines";
import { formatBudgetRange } from "@/app/requests/request-ui";
import { formatUsd } from "@/lib/format";
import { gmtOffsetLabel } from "@/lib/geo";

type Editor = {
  userId: string;
  handle: string;
  name: string;
  rateMinCents: number | null;
  primaryDiscipline?: string | null;
  timezone?: string | null;
  kind?: "creator" | "agency";
  budgetMaxCents?: number | null;
};

const TIMELINES = [
  { value: "", label: "Flexible" },
  { value: "2 weeks", label: "2 weeks" },
  { value: "1 month", label: "1 month" },
  { value: "3 months", label: "3 months" },
  { value: "custom", label: "Other" },
] as const;

type TimelineChoice = (typeof TIMELINES)[number]["value"];

const DEADLINES = [
  { value: "", label: "Flexible" },
  { value: "3", label: "3 days" },
  { value: "7", label: "1 week" },
  { value: "14", label: "2 weeks" },
  { value: "custom", label: "Pick a date" },
] as const;

type DeadlineChoice = (typeof DEADLINES)[number]["value"];

/** YYYY-MM-DD in the visitor's time zone, `days` from today. */
function localDate(days = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const initialState: HireFormState = { status: "idle", values: {}, errors: {} };

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function CloseIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  );
}

export function HireSheet({
  editor,
  onClose,
  claudeEnabled,
}: {
  editor: Editor;
  onClose: () => void;
  /** Show "Help me write this". When omitted, the sheet asks the server. */
  claudeEnabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    sendHireRequest,
    initialState,
  );
  const isAgency = editor.kind === "agency";
  const [deadlineChoice, setDeadlineChoice] = useState<DeadlineChoice>("");
  const [timelineChoice, setTimelineChoice] = useState<TimelineChoice>("");
  const [customTimeline, setCustomTimeline] = useState("");
  const [customDate, setCustomDate] = useState("");
  const [today] = useState(() => localDate());
  // Client-only (the sheet opens after a click), so the current offset is safe to compute here.
  const [offset] = useState(() => gmtOffsetLabel(editor.timezone));
  const dialogRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const uid = useId();
  const [aiOn, setAiOn] = useState(claudeEnabled ?? false);
  const [briefDraft, setBriefDraft] = useState<BriefDraft | null>(null);
  const [assisting, setAssisting] = useState(false);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [disciplineValue, setDisciplineValue] = useState<string | null>(null);
  const titleId = `${uid}-title`;

  const firstName = isAgency
    ? editor.name
    : editor.name.split(" ")[0] || `@${editor.handle}`;
  const rate = isAgency
    ? formatBudgetRange(editor.rateMinCents, editor.budgetMaxCents)
    : formatUsd(editor.rateMinCents);
  const sent = state.status === "success";
  const defaultDiscipline =
    state.values.discipline ??
    (isDiscipline(editor.primaryDiscipline)
      ? editor.primaryDiscipline
      : DISCIPLINES[0].slug);

  const deadline =
    deadlineChoice === ""
      ? ""
      : deadlineChoice === "custom"
        ? customDate
        : localDate(Number(deadlineChoice));

  // Lock page scroll and move focus into the sheet while it's open.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first =
      dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]");
    first?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Callers that don't know whether Claude is configured: ask the server once.
  useEffect(() => {
    if (claudeEnabled !== undefined) return;
    let live = true;
    aiAvailable()
      .then((on) => live && setAiOn(on))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [claudeEnabled]);

  /** Sends what the hirer typed so far to the brief writer. */
  async function helpMeWrite() {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const get = (k: string) => {
      const v = data.get(k);
      return typeof v === "string" ? v.trim() : "";
    };
    const roughIdea = [
      isAgency ? get("projectScope") : get("package"),
      get("message"),
    ]
      .filter(Boolean)
      .join("\n\n");
    if (roughIdea.length < 10) {
      setAssistError(
        "Write a sentence or two about the project first, then try again.",
      );
      return;
    }
    setAssistError(null);
    setAssisting(true);
    const result = await writeHireBrief({
      editorId: editor.userId,
      roughIdea,
      discipline: isAgency ? null : get("discipline") || null,
      today,
    });
    setAssisting(false);
    if (!result.ok) {
      setAssistError(result.error);
      return;
    }
    setBriefDraft(toDraft(result.data));
  }

  /** Copies the edited suggestion into the form fields. The hirer still presses Send. */
  function applyBrief() {
    const form = formRef.current;
    if (!form || !briefDraft) return;
    const setField = (name: string, value: string) => {
      const el = form.elements.namedItem(name);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
        el.value = value;
    };
    const money = (v: string) => {
      const n = Number(v.replace(/[$,\s]/g, ""));
      return v.trim() && Number.isFinite(n) && n > 0
        ? String(Math.round(n))
        : "";
    };
    if (isAgency) {
      setField("projectScope", composeScope(briefDraft));
      setField(
        "message",
        composeBrief(briefDraft, { includeDeliverables: false }),
      );
      if (money(briefDraft.budgetMin))
        setField("budget", money(briefDraft.budgetMin));
      if (money(briefDraft.budgetMax))
        setField("budgetMax", money(briefDraft.budgetMax));
      if (briefDraft.deadline.trim()) {
        setTimelineChoice("custom");
        setCustomTimeline(briefDraft.deadline.trim().slice(0, 120));
      }
    } else {
      setField("package", briefDraft.title.trim().slice(0, 120));
      setField(
        "message",
        composeBrief(briefDraft, { includeDeliverables: true }),
      );
      if (money(briefDraft.budgetMin))
        setField("budget", money(briefDraft.budgetMin));
      const d = briefDraft.deadline.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today) {
        setDeadlineChoice("custom");
        setCustomDate(d);
      }
    }
    setBriefDraft(null);
    form.querySelector<HTMLElement>('[name="message"]')?.focus();
  }

  const assistButton = aiOn ? (
    <button
      type="button"
      onClick={helpMeWrite}
      disabled={assisting}
      aria-describedby={`${uid}-assist-hint`}
      className="flex min-h-11 items-center rounded-pill border border-border px-3 text-sm font-semibold hover:border-text-muted disabled:opacity-60"
    >
      {assisting ? "Writing…" : "Help me write this"}
    </button>
  ) : null;

  const assistPanel = aiOn ? (
    <>
      <p id={`${uid}-assist-hint`} className="text-xs text-text-muted">
        Type a rough idea, then Help me write this turns it into a clear brief
        you can edit.
      </p>
      {assistError && (
        <p role="alert" className="text-sm text-danger">
          {assistError}
        </p>
      )}
      {briefDraft && (
        <BriefPreview
          draft={briefDraft}
          onChange={setBriefDraft}
          onUse={applyBrief}
          onDiscard={() => setBriefDraft(null)}
          creatorFirstName={firstName}
          isAgency={isAgency}
        />
      )}
    </>
  ) : null;

  // After sending, focus the confirmation's close button.
  useEffect(() => {
    if (sent) {
      dialogRef.current?.querySelector<HTMLElement>("[data-done]")?.focus();
    }
  }, [sent]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const items = [
      ...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    ];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const err = state.errors;
  const inputClass =
    "w-full rounded-md border border-border bg-bg px-3 py-3 text-base text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-invalid:border-danger";

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        className="absolute inset-0 bg-black/70"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-y-auto rounded-t-xl border border-border bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-xl"
      >
        <div
          className="mx-auto mb-4 h-1 w-10 rounded-pill bg-border sm:hidden"
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id={titleId}
              className="font-display text-2xl font-bold tracking-tight"
            >
              {sent ? "Request sent" : `Hire ${firstName}`}
            </h2>
            {!sent && (
              <p className="mt-1 text-sm text-text-muted">
                @{editor.handle}
                {isAgency
                  ? ` · Agency${rate ? ` · Typical project ${rate}` : ""}`
                  : rate
                    ? ` · Starts at ${rate}`
                    : ""}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mt-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-text-muted hover:bg-bg hover:text-text"
          >
            <CloseIcon />
          </button>
        </div>

        {sent ? (
          <div className="flex flex-col items-center gap-4 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-pill bg-accent text-on-accent">
              <CheckIcon />
            </div>
            <p className="text-lg font-semibold" role="status">
              Request sent to {state.editorName ?? editor.name}
            </p>
            <p className="max-w-sm text-sm text-text-muted">
              {isAgency ? "The agency" : firstName} will see it in their inbox
              and can accept or decline. You can follow it on your requests
              page.
            </p>
            <div className="mt-2 flex w-full flex-col gap-3 sm:flex-row">
              <Link
                href="/requests"
                className="flex min-h-12 flex-1 items-center justify-center rounded-lg border border-border px-5 font-semibold hover:border-text-muted"
              >
                View my requests
              </Link>
              <button
                type="button"
                data-done
                onClick={onClose}
                className="min-h-12 flex-1 rounded-lg bg-accent px-5 font-bold text-on-accent hover:brightness-110"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form
            ref={formRef}
            action={formAction}
            className="mt-5 flex flex-col gap-5"
          >
            {isAgency ? (
              <AgencyFields
                uid={uid}
                firstName={firstName}
                state={state}
                inputClass={inputClass}
                editor={editor}
                timelineChoice={timelineChoice}
                setTimelineChoice={setTimelineChoice}
                customTimeline={customTimeline}
                setCustomTimeline={setCustomTimeline}
                assistButton={assistButton}
                assistPanel={assistPanel}
              />
            ) : (
              <>
                <input type="hidden" name="editorId" value={editor.userId} />
                <input type="hidden" name="deadline" value={deadline} />

                {err.form && (
                  <p
                    role="alert"
                    className="rounded-md border border-danger/40 px-3 py-2 text-sm text-danger"
                  >
                    {err.form}
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  <span id={`${uid}-need`} className="font-semibold">
                    What do you need?
                  </span>
                  <label htmlFor={`${uid}-discipline`} className="sr-only">
                    Kind of creator
                  </label>
                  <select
                    id={`${uid}-discipline`}
                    name="discipline"
                    defaultValue={defaultDiscipline}
                    onChange={(e) => setDisciplineValue(e.target.value)}
                    aria-describedby={`${uid}-need${err.discipline ? ` ${uid}-discipline-error` : ""}`}
                    aria-invalid={!!err.discipline}
                    className={`${inputClass} min-h-12 cursor-pointer`}
                  >
                    {DISCIPLINES.map((d) => (
                      <option key={d.slug} value={d.slug}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <FieldError
                    id={`${uid}-discipline-error`}
                    message={err.discipline}
                  />
                  <label htmlFor={`${uid}-package`} className="sr-only">
                    Project summary
                  </label>
                  <input
                    id={`${uid}-package`}
                    name="package"
                    data-autofocus
                    maxLength={120}
                    defaultValue={state.values.package ?? ""}
                    placeholder="e.g. 4 TikTok edits from a podcast episode"
                    aria-invalid={!!err.package}
                    aria-describedby={`${uid}-need${err.package ? ` ${uid}-package-error` : ""}`}
                    className={inputClass}
                  />
                  <FieldError
                    id={`${uid}-package-error`}
                    message={err.package}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor={`${uid}-budget`} className="font-semibold">
                    Budget{" "}
                    <span className="font-normal text-text-muted">
                      (USD, optional)
                    </span>
                  </label>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted"
                      aria-hidden="true"
                    >
                      $
                    </span>
                    <input
                      id={`${uid}-budget`}
                      name="budget"
                      type="number"
                      inputMode="decimal"
                      min={1}
                      step="any"
                      defaultValue={state.values.budget ?? ""}
                      placeholder={
                        editor.rateMinCents
                          ? String(Math.round(editor.rateMinCents / 100))
                          : "250"
                      }
                      aria-invalid={!!err.budget}
                      aria-describedby={
                        err.budget ? `${uid}-budget-error` : undefined
                      }
                      className={`${inputClass} pl-7`}
                    />
                  </div>
                  <FieldError id={`${uid}-budget-error`} message={err.budget} />
                  <PriceHint
                    audience="hirer"
                    kind="creator"
                    discipline={disciplineValue ?? defaultDiscipline}
                  />
                </div>

                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 font-semibold">Deadline</legend>
                  {offset && (
                    <p className="-mt-1 mb-1 text-sm text-text-muted">
                      {firstName} is on {offset}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {DEADLINES.map((opt) => {
                      const selected = deadlineChoice === opt.value;
                      return (
                        <button
                          key={opt.value || "none"}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setDeadlineChoice(opt.value)}
                          className={`min-h-11 rounded-pill border px-4 text-sm font-semibold transition-colors ${
                            selected
                              ? "border-accent bg-accent text-on-accent"
                              : "border-border hover:border-text-muted"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {deadlineChoice === "custom" && (
                    <div className="mt-1 flex flex-col gap-2">
                      <label
                        htmlFor={`${uid}-date`}
                        className="text-sm text-text-muted"
                      >
                        Deliver by
                      </label>
                      <input
                        id={`${uid}-date`}
                        type="date"
                        min={today}
                        value={customDate}
                        onChange={(e) => setCustomDate(e.target.value)}
                        aria-invalid={!!err.deadline}
                        className={inputClass}
                      />
                    </div>
                  )}
                  <FieldError
                    id={`${uid}-deadline-error`}
                    message={err.deadline}
                  />
                </fieldset>

                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor={`${uid}-message`} className="font-semibold">
                      Brief
                    </label>
                    {assistButton}
                  </div>
                  <textarea
                    id={`${uid}-message`}
                    name="message"
                    required
                    maxLength={4000}
                    rows={5}
                    defaultValue={state.values.message ?? ""}
                    placeholder={`Tell ${firstName} about the project: platform, length, style, references.`}
                    aria-invalid={!!err.message}
                    aria-describedby={
                      err.message ? `${uid}-message-error` : undefined
                    }
                    className={`${inputClass} resize-y`}
                  />
                  <FieldError
                    id={`${uid}-message-error`}
                    message={err.message}
                  />
                  {assistPanel}
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor={`${uid}-footage`} className="font-semibold">
                    Footage link{" "}
                    <span className="font-normal text-text-muted">
                      (optional)
                    </span>
                  </label>
                  <input
                    id={`${uid}-footage`}
                    name="footageUrl"
                    type="url"
                    inputMode="url"
                    defaultValue={state.values.footageUrl ?? ""}
                    placeholder="https://drive.google.com/…"
                    aria-invalid={!!err.footageUrl}
                    aria-describedby={
                      err.footageUrl ? `${uid}-footage-error` : undefined
                    }
                    className={inputClass}
                  />
                  <FieldError
                    id={`${uid}-footage-error`}
                    message={err.footageUrl}
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={pending}
              className="min-h-12 rounded-lg bg-accent px-5 text-base font-bold text-on-accent hover:brightness-110 disabled:opacity-60"
            >
              {pending ? "Sending…" : "Send request"}
            </button>
            <p className="text-center text-xs text-text-muted">
              Payments and escrow are coming later. Sending a request
              doesn&apos;t charge you.
            </p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}

function AgencyFields({
  uid,
  firstName,
  state,
  inputClass,
  editor,
  timelineChoice,
  setTimelineChoice,
  customTimeline,
  setCustomTimeline,
  assistButton,
  assistPanel,
}: {
  uid: string;
  firstName: string;
  state: HireFormState;
  inputClass: string;
  editor: Editor;
  timelineChoice: TimelineChoice;
  setTimelineChoice: (v: TimelineChoice) => void;
  customTimeline: string;
  setCustomTimeline: (v: string) => void;
  assistButton: ReactNode;
  assistPanel: ReactNode;
}) {
  const err = state.errors;
  const picked = new Set(
    (state.values.services ?? "").split(",").filter(Boolean),
  );
  const timeline =
    timelineChoice === "custom" ? customTimeline : timelineChoice;

  return (
    <>
      <input type="hidden" name="editorId" value={editor.userId} />
      <input type="hidden" name="kind" value="agency" />
      <input type="hidden" name="timeline" value={timeline} />

      {err.form && (
        <p
          role="alert"
          className="rounded-md border border-danger/40 px-3 py-2 text-sm text-danger"
        >
          {err.form}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor={`${uid}-scope`} className="font-semibold">
          Project scope
        </label>
        <textarea
          id={`${uid}-scope`}
          name="projectScope"
          data-autofocus
          required
          maxLength={4000}
          rows={3}
          defaultValue={state.values.projectScope ?? ""}
          placeholder="e.g. A 6-video launch campaign: one hero film plus 5 cutdowns for TikTok and Reels"
          aria-invalid={!!err.projectScope}
          aria-describedby={err.projectScope ? `${uid}-scope-error` : undefined}
          className={`${inputClass} resize-y`}
        />
        <FieldError id={`${uid}-scope-error`} message={err.projectScope} />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">
          Services needed{" "}
          <span className="font-normal text-text-muted">
            (pick any that apply)
          </span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {AGENCY_SERVICES.map((svc) => (
            <label key={svc.slug} className="relative">
              <input
                type="checkbox"
                name="services"
                value={svc.slug}
                defaultChecked={picked.has(svc.slug)}
                className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
              <span className="flex min-h-11 items-center rounded-pill border border-border px-4 text-sm font-semibold transition-colors peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent peer-hover:border-text-muted peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
                {svc.label}
              </span>
            </label>
          ))}
        </div>
        <FieldError id={`${uid}-services-error`} message={err.services} />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">
          Budget range{" "}
          <span className="font-normal text-text-muted">(USD, optional)</span>
        </legend>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ["budget", "Minimum", editor.rateMinCents, "2000"],
              ["budgetMax", "Maximum", editor.budgetMaxCents, "5000"],
            ] as const
          ).map(([name, label, hintCents, fallback]) => (
            <div key={name} className="flex flex-col gap-1">
              <label
                htmlFor={`${uid}-${name}`}
                className="text-sm text-text-muted"
              >
                {label}
              </label>
              <div className="relative">
                <span
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                >
                  $
                </span>
                <input
                  id={`${uid}-${name}`}
                  name={name}
                  type="number"
                  inputMode="decimal"
                  min={1}
                  step="any"
                  defaultValue={state.values[name] ?? ""}
                  placeholder={
                    hintCents ? String(Math.round(hintCents / 100)) : fallback
                  }
                  aria-invalid={!!err[name]}
                  aria-describedby={
                    err[name] ? `${uid}-${name}-error` : undefined
                  }
                  className={`${inputClass} pl-7`}
                />
              </div>
              <FieldError id={`${uid}-${name}-error`} message={err[name]} />
            </div>
          ))}
        </div>
        <PriceHint
          audience="hirer"
          kind="agency"
          discipline={editor.primaryDiscipline ?? null}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Timeline</legend>
        <div className="flex flex-wrap gap-2">
          {TIMELINES.map((opt) => {
            const selected = timelineChoice === opt.value;
            return (
              <button
                key={opt.value || "none"}
                type="button"
                aria-pressed={selected}
                onClick={() => setTimelineChoice(opt.value)}
                className={`min-h-11 rounded-pill border px-4 text-sm font-semibold transition-colors ${
                  selected
                    ? "border-accent bg-accent text-on-accent"
                    : "border-border hover:border-text-muted"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {timelineChoice === "custom" && (
          <div className="mt-1 flex flex-col gap-2">
            <label
              htmlFor={`${uid}-timeline`}
              className="text-sm text-text-muted"
            >
              Your timeline
            </label>
            <input
              id={`${uid}-timeline`}
              maxLength={120}
              value={customTimeline}
              onChange={(e) => setCustomTimeline(e.target.value)}
              placeholder="e.g. Live by March 1, shoot in January"
              aria-invalid={!!err.timeline}
              aria-describedby={
                err.timeline ? `${uid}-timeline-error` : undefined
              }
              className={inputClass}
            />
          </div>
        )}
        <FieldError id={`${uid}-timeline-error`} message={err.timeline} />
      </fieldset>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${uid}-message`} className="font-semibold">
            Brief
          </label>
          {assistButton}
        </div>
        <textarea
          id={`${uid}-message`}
          name="message"
          required
          maxLength={4000}
          rows={5}
          defaultValue={state.values.message ?? ""}
          placeholder={`Tell ${firstName} about your brand, audience, goals, deliverables and references.`}
          aria-invalid={!!err.message}
          aria-describedby={err.message ? `${uid}-message-error` : undefined}
          className={`${inputClass} resize-y`}
        />
        <FieldError id={`${uid}-message-error`} message={err.message} />
        {assistPanel}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${uid}-footage`} className="font-semibold">
          Links or footage{" "}
          <span className="font-normal text-text-muted">(optional)</span>
        </label>
        <input
          id={`${uid}-footage`}
          name="footageUrl"
          type="url"
          inputMode="url"
          defaultValue={state.values.footageUrl ?? ""}
          placeholder="https://drive.google.com/…"
          aria-invalid={!!err.footageUrl}
          aria-describedby={err.footageUrl ? `${uid}-footage-error` : undefined}
          className={inputClass}
        />
        <FieldError id={`${uid}-footage-error`} message={err.footageUrl} />
      </div>
    </>
  );
}
