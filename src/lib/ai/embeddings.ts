import "server-only";
import path from "node:path";
import { EMBEDDING_MODEL } from "./vector-utils";

export {
  EMBEDDING_DIMS,
  EMBEDDING_MODEL,
  contentHash,
  toPgVector,
} from "./vector-utils";

/**
 * Local sentence embeddings (no API): all-MiniLM-L6-v2 via transformers.js, 384 dims,
 * normalized so cosine similarity = dot product. The model (~23 MB) is downloaded once
 * into ./.cache/models and reused.
 */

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
