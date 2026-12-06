// Plain helpers shared by the app and Node scripts (no "server-only", relative imports only).
import { createHash } from "node:crypto";

export const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
export const EMBEDDING_DIMS = 384;

/** pgvector literal for PostgREST, e.g. "[0.1,0.2,...]" */
export function toPgVector(vector: number[]): string {
  return `[${vector.map((x) => Number(x.toFixed(6))).join(",")}]`;
}

export function contentHash(text: string): string {
  return createHash("sha256")
    .update(`${EMBEDDING_MODEL}\n${text}`)
    .digest("hex")
    .slice(0, 32);
}
