/**
 * Cloudflare Worker: serves the result site only. The scan runs elsewhere (`bun run scan`, daily in
 * GitHub Actions); the deploy copies its data into public/data/ and uploads it with the pages.
 * Every request needs the password (HTTP Basic, any user name, secret VIEW_PASSWORD).
 */
export interface Env {
  ASSETS: Fetcher;
  VIEW_PASSWORD?: string;
}

function authorized(req: Request, env: Env) {
  if (!env.VIEW_PASSWORD) return false;
  const h = req.headers.get("Authorization") ?? "";
  if (!h.startsWith("Basic ")) return false;
  let given = "";
  try {
    given = atob(h.slice(6)).split(":").slice(1).join(":");
  } catch {
    return false;
  }
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(env.VIEW_PASSWORD);
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!authorized(req, env))
      return new Response("Password required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="cws-new-terms"' } });
    const url = new URL(req.url);
    // a missing data file is a 404, not the app shell
    if (url.pathname.startsWith("/data/")) {
      const r = await env.ASSETS.fetch(req);
      if ((r.headers.get("Content-Type") ?? "").startsWith("text/html")) return new Response("Not found", { status: 404 });
      return r;
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
