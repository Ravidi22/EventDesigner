// The caller's address, as the app is told it on Cloudflare (EVE-101).
//
// The sign-in limit and the bot check read x-forwarded-for (Better Auth's default, lib/auth/auth-call.ts,
// lib/bot-check/refuse.ts). Vercel overwrites that header, so there it is the truth. Cloudflare only
// APPENDS to it: the first address in it is whatever the caller typed, and a script that types a new
// one each time is never limited. Cloudflare's own word is cf-connecting-ip, which its edge overwrites.
//
// So the Worker's entry replaces the header before the app sees the request, and the app never reads
// cf-connecting-ip itself. That is the safe way round: anywhere else cf-connecting-ip is a header any
// caller can send, and nothing outside this folder looks at it.

/** `incoming` with every client-address header saying what Cloudflare says, or saying nothing. */
export function withClientIp(incoming: Headers): Headers {
  const headers = new Headers(incoming);
  const ip = incoming.get("cf-connecting-ip")?.trim();
  for (const name of ["x-forwarded-for", "x-real-ip"]) {
    if (ip) headers.set(name, ip);
    else headers.delete(name);
  }
  return headers;
}
