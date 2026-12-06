import { z } from "zod";
import { logEvent } from "@/lib/events";

const bodySchema = z.object({ reelId: z.uuid() });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid reelId" }, { status: 400 });
  }
  await logEvent("reel_play", parsed.data.reelId);
  return new Response(null, { status: 204 });
}
