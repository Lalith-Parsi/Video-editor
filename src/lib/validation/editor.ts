import { z } from "zod";
import { AGENCY_SERVICE_SLUGS, TEAM_SIZES } from "@/lib/agencies";
import { DISCIPLINE_SLUGS } from "@/lib/disciplines";
import { isCountryCode, isTimeZone } from "@/lib/geo";

export const RESERVED_HANDLES = new Set([
  "admin",
  "api",
  "app",
  "auth",
  "e",
  "editor",
  "editors",
  "explore",
  "help",
  "hire",
  "hirer",
  "login",
  "logout",
  "me",
  "new",
  "onboarding",
  "settings",
  "signin",
  "signup",
  "support",
  "www",
]);

export const AVAILABILITY = [
  { value: "available", label: "Available now" },
  { value: "limited", label: "Limited availability" },
  { value: "booked", label: "Fully booked" },
] as const;

export const availabilityLabel = (value: string | null) =>
  AVAILABILITY.find((a) => a.value === value)?.label ?? null;

const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

/** "Gaming, Podcasts , gaming" -> ["Gaming", "Podcasts"] */
export const tagList = (label: string, { min = 0, max = 10 } = {}) =>
  z
    .string()
    .transform((s) => {
      const seen = new Set<string>();
      return s
        .split(",")
        .map((t) => t.trim().replace(/\s+/g, " "))
        .filter((t) => {
          const key = t.toLowerCase();
          if (!t || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
    })
    .pipe(
      z
        .array(z.string().max(40, `Keep each ${label} under 40 characters.`))
        .min(min, `Add at least ${min} ${label}.`)
        .max(max, `Add up to ${max} ${label}.`),
    );

/** ISO alpha-2 country code from the location picker; "" -> null when optional. */
export const countryField = (required: boolean) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (v) => (v === "" ? !required : isCountryCode(v)),
      required
        ? "Pick your country from the list."
        : "Pick a country from the list.",
    )
    .transform((v) => v || null);

export const cityField = z
  .string()
  .trim()
  .max(80, "Keep the city under 80 characters.")
  .transform((v) => v || null);

export const timezoneField = z
  .string()
  .trim()
  .max(64, "Pick a time zone from the list.")
  .refine((v) => v === "" || isTimeZone(v), "Pick a time zone from the list.")
  .transform((v) => v || null);

export const primaryDisciplineField = z.enum(DISCIPLINE_SLUGS, {
  error: "Pick what you mainly do.",
});

/** Comma-joined slugs (the action joins the multi-value FormData field). */
export const secondaryDisciplinesField = z
  .string()
  .transform((s) => [
    ...new Set(
      s
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ])
  .pipe(
    z
      .array(
        z.enum(DISCIPLINE_SLUGS, {
          error: "Pick from the listed disciplines.",
        }),
      )
      .max(4, "Pick up to 4 other disciplines."),
  );

export const handleField = z
  .string()
  .trim()
  .toLowerCase()
  .transform((h) => h.replace(/^@/, ""))
  .pipe(
    z
      .string()
      .regex(
        /^[a-z0-9_]{3,30}$/,
        "Use 3–30 lowercase letters, numbers or underscores.",
      )
      .refine(
        (h) => !RESERVED_HANDLES.has(h),
        "That handle is reserved. Pick another.",
      ),
  );

export const headlineField = z
  .string()
  .trim()
  .min(1, "Add a one-line headline.")
  .max(120, "Keep the headline under 120 characters.");

export const languagesField = tagList("language", { min: 1 });

export const turnaroundDaysField = z
  .preprocess(
    emptyToUndefined,
    z.coerce.number({ error: "Enter a turnaround in days." }),
  )
  .pipe(
    z
      .number()
      .int("Use whole days.")
      .min(1, "Turnaround is at least 1 day.")
      .max(90, "Turnaround is at most 90 days."),
  );

export const availabilityField = z.enum(
  AVAILABILITY.map((a) => a.value) as [string, ...string[]],
  { error: "Pick your availability." },
);

export const editorProfileSchema = z.object({
  primaryDiscipline: primaryDisciplineField,
  secondaryDisciplines: secondaryDisciplinesField,
  country: countryField(true),
  city: cityField,
  timezone: timezoneField,
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(80, "Keep your name under 80 characters."),
  handle: handleField,
  headline: headlineField,
  bio: z.string().trim().max(2000, "Keep the bio under 2,000 characters."),
  niches: tagList("niche", { min: 1 }),
  styles: tagList("style"),
  tools: tagList("tool"),
  languages: languagesField,
  rate: z
    .preprocess(
      emptyToUndefined,
      z.coerce.number({ error: "Enter a starting rate in US dollars." }),
    )
    .pipe(
      z
        .number()
        .min(1, "Enter a starting rate of at least $1.")
        .max(100000, "That rate looks too high."),
    )
    .transform((dollars) => Math.round(dollars * 100)),
  turnaroundDays: turnaroundDaysField,
  availability: availabilityField,
});

export type EditorProfileInput = z.input<typeof editorProfileSchema>;
export type EditorProfileFields = keyof EditorProfileInput;

/** Comma-joined values (the action joins multi-value FormData fields) -> unique array. */
const commaList = z.string().transform((s) => [
  ...new Set(
    s
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  ),
]);

/** Optional whole-dollar amount -> cents (null when empty). */
const optionalUsdCents = (label: string) =>
  z
    .preprocess(
      emptyToUndefined,
      z.coerce
        .number({ error: `Enter the ${label} in US dollars.` })
        .optional(),
    )
    .pipe(
      z
        .number()
        .min(0, `The ${label} can't be negative.`)
        .max(10_000_000, `That ${label} looks too high.`)
        .optional(),
    )
    .transform((dollars) =>
      dollars === undefined ? null : Math.round(dollars * 100),
    );

export const agencyProfileSchema = z
  .object({
    primaryDiscipline: primaryDisciplineField,
    secondaryDisciplines: secondaryDisciplinesField,
    country: countryField(true),
    city: cityField,
    timezone: timezoneField,
    otherCountries: commaList
      .transform((codes) => codes.map((c) => c.toUpperCase()))
      .pipe(
        z
          .array(
            z.string().refine(isCountryCode, "Pick countries from the list."),
          )
          .max(20, "Pick up to 20 countries."),
      ),
    name: z
      .string()
      .trim()
      .min(1, "Enter your agency's name.")
      .max(80, "Keep the name under 80 characters."),
    handle: handleField,
    headline: headlineField,
    bio: z
      .string()
      .trim()
      .max(2000, "Keep the description under 2,000 characters."),
    services: commaList.pipe(
      z
        .array(
          z.enum(AGENCY_SERVICE_SLUGS, {
            error: "Pick from the listed services.",
          }),
        )
        .min(1, "Pick at least one service."),
    ),
    teamSize: z.enum(TEAM_SIZES, { error: "Pick your team size." }),
    budgetMin: optionalUsdCents("minimum budget"),
    budgetMax: optionalUsdCents("maximum budget"),
    turnaroundDays: turnaroundDaysField,
    availability: availabilityField,
    website: z
      .string()
      .trim()
      .max(200, "Keep the website under 200 characters.")
      .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
      .refine((v) => {
        if (!v) return true;
        try {
          const u = new URL(v);
          return (
            (u.protocol === "http:" || u.protocol === "https:") &&
            u.hostname.includes(".")
          );
        } catch {
          return false;
        }
      }, "Enter a valid website, e.g. https://studio.com.")
      .transform((v) => v || null),
    languages: languagesField,
    niches: tagList("niche"),
  })
  .superRefine((d, ctx) => {
    if (
      d.budgetMin != null &&
      d.budgetMax != null &&
      d.budgetMin > d.budgetMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["budgetMax"],
        message: "The maximum must be at least the minimum.",
      });
    }
  });

export type AgencyProfileInput = z.input<typeof agencyProfileSchema>;
export type AgencyProfileFields = keyof AgencyProfileInput;
