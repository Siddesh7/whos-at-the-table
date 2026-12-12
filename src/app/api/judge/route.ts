import { judgeAudio } from "@/server/judge";

export const maxDuration = 30;

const SR = 16000;
const MAX_SECONDS = 15;

/** POST raw 16 kHz mono Float32 PCM (little-endian). Returns accent probabilities and a transcript. */
export async function POST(req: Request) {
  const buf = await req.arrayBuffer();
  if (buf.byteLength % 4 !== 0 || buf.byteLength < 4 || buf.byteLength > SR * MAX_SECONDS * 4) {
    return Response.json({ error: "Send up to 15 seconds of 16 kHz mono float32 audio." }, { status: 400 });
  }
  const pcm = new Float32Array(buf);
  for (let i = 0; i < pcm.length; i++) if (!Number.isFinite(pcm[i])) pcm[i] = 0;
  try {
    const verdict = await judgeAudio(pcm);
    return Response.json(verdict, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("judge failed", err);
    return Response.json({ error: "The judge had a hiccup. Try again." }, { status: 500 });
  }
}

/** GET warms the models so the first real attempt is quick. */
export async function GET() {
  const { warmUp } = await import("@/server/judge");
  await warmUp();
  return Response.json({ ok: true });
}
