import { z } from "zod";
import { DISCIPLINE_SLUGS } from "@/lib/disciplines";
import { REEL_LIMITS } from "@/lib/media/video-storage";

const LINK_HOSTS = ["youtube.com", "youtu.be", "tiktok.com", "instagram.com"];

/** True for https links on YouTube, TikTok or Instagram (any subdomain). */
export function isAllowedReelLink(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

const optionalTag = (label: string) =>
  z
    .string()
    .trim()
    .max(40, `Keep the ${label} under 40 characters.`)
    .transform((s) => s.replace(/\s+/g, " ") || null);

export const reelMetaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give your reel a title.")
    .max(100, "Keep the title under 100 characters."),
  niche: optionalTag("niche"),
  style: optionalTag("style"),
  format: z.enum(["short", "long"], { error: "Pick short or long form." }),
  /** Null/omitted: the database defaults it to the creator's primary discipline. */
  discipline: z
    .enum(DISCIPLINE_SLUGS, { error: "Pick what this reel shows." })
    .nullable()
    .optional(),
});

export const createReelSchema = reelMetaSchema
  .extend({
    storagePath: z.string().min(1).max(300).nullable(),
    posterPath: z.string().min(1).max(300).nullable(),
    durationS: z
      .number()
      .positive("We couldn't read this video's length.")
      .max(
        REEL_LIMITS.freeMaxDurationS,
        `Free plan reels can be at most ${REEL_LIMITS.freeMaxDurationS} seconds.`,
      )
      .nullable(),
    sourceUrl: z
      .string()
      .trim()
      .max(2000, "That link is too long.")
      .refine(
        isAllowedReelLink,
        "Use an https link from YouTube, TikTok or Instagram.",
      )
      .nullable(),
  })
  .superRefine((d, ctx) => {
    if (!d.storagePath && !d.sourceUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["video"],
        message: "Upload a video or paste a link.",
      });
    }
    if (d.storagePath && d.sourceUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["video"],
        message: "Choose either a video file or a link, not both.",
      });
    }
    if (d.storagePath && d.durationS == null) {
      ctx.addIssue({
        code: "custom",
        path: ["video"],
        message: "We couldn't read this video's length. Try another file.",
      });
    }
  });

export type CreateReelInput = z.input<typeof createReelSchema>;
export type CreateReelField =
  "title" | "discipline" | "niche" | "style" | "format" | "video" | "sourceUrl";
