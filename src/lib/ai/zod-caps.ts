import { z } from "zod";

/**
 * Lenient limits for model output: trim over-long strings and lists instead of rejecting the
 * whole answer (JSON schema output can't enforce lengths, so a slightly long field is common).
 */
export const capStr = (max: number) =>
  z.string().transform((s) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s));

export const capList = <T extends z.ZodType>(item: T, max: number) =>
  z.array(item).transform((a) => a.slice(0, max));
