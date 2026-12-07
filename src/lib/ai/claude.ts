import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** The one model used for AI features. */
export const CLAUDE_MODEL = "claude-sonnet-5-5";
export const SERVER_SIDE_FALLBACK_BETA = "server-side-fallback-2026-07-01";

let client: Anthropic | null = null;

/**
 * True when the SDK can find credentials: ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN, or a
 * profile from `ant auth login` (stored under ~/.config/anthropic). Features check this
 * first and fall back to rule-based output instead of making a request that would fail.
 */
export function claudeAvailable(): boolean {
  if (process.env.AI_DISABLE_CLAUDE === "true") return false;
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
    return true;
  if (process.env.ANTHROPIC_PROFILE) return true;
  const configDir = process.env.XDG_CONFIG_HOME
    ? path.join(process.env.XDG_CONFIG_HOME, "anthropic")
    : path.join(os.homedir(), ".config", "anthropic");
  return existsSync(configDir);
}

/** Shared Anthropic client (zero-arg: resolves credentials from the environment). */
export function claude(): Anthropic {
  client ??= new Anthropic();
  return client;
}
