import "server-only";
import { createHash } from "node:crypto";
import path from "node:path";

/**
 * Local sentence embeddings (no API): all-MiniLM-L6-v2 via transformers.js, 384 dims,
 * normalized so cosine similarity = dot product. The model (~23 MB) is downloaded once
 * into ./.cache/models and reused.
 */
export const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
export const EMBEDDING_DIMS = 384;

type Extractor = (
  texts: string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ tolist(): number[][] }>;

let extractorPromise: Promise<Extractor> | null = null;

async function getExtractor(): Promise<Extractor> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.cacheDir =
        process.env.AI_MODEL_CACHE_DIR ??
        path.join(process.cwd(), ".cache", "models");
      env.allowRemoteModels = process.env.AI_ALLOW_MODEL_DOWNLOAD !== "false";
      const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, {
        dtype: "q8",
      });
      return extractor as unknown as Extractor;
    })().catch((error) => {
      extractorPromise = null; // retry on next call
      throw error;
    });
  }
  return extractorPromise;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const extractor = await getExtractor();
  const output = await extractor(texts, { pooling: "mean", normalize: true });
  return output.tolist();
}

export async function embedText(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  return vector;
}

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
