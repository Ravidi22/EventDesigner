// POST /api/dev/dive-frame?folder=&name= — dev only. The landing film's render tool draws each frame in the
// browser and posts the bytes here; they land under .dive-out/ (git-ignored) for the encoder script.
// 404 in production. Behind the session like everything not listed PUBLIC in proxy.ts: the tool is used signed in.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { frameTarget } from "@/lib/showcase/frame-target";

const MAX_BYTES = 32 * 1024 * 1024;

export async function POST(request: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 404 });

  const url = new URL(request.url);
  const target = frameTarget(url.searchParams.get("folder") ?? "", url.searchParams.get("name") ?? "");
  if (!target) return new Response("bad folder or name", { status: 400 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return new Response("too large", { status: 413 });

  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) return new Response("too large", { status: 413 });

  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return new Response(null, { status: 200 });
}
