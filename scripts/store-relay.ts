/**
 * For `wrangler dev` behind a proxy that workerd cannot use: relays GETs to the real Chrome Web Store.
 * Run `bun run scripts/store-relay.ts` and set CWS_BASE=http://localhost:8790 in .dev.vars.
 */
const BASE = "https://chromewebstore.google.com";
Bun.serve({
  port: 8790,
  async fetch(req) {
    const u = new URL(req.url);
    const r = await fetch(BASE + u.pathname + u.search, { headers: { "User-Agent": req.headers.get("User-Agent") ?? "", "Accept-Language": "en-US" } });
    return new Response(await r.text(), { status: r.status, headers: { "Content-Type": r.headers.get("Content-Type") ?? "text/html" } });
  },
});
console.log("relay on http://localhost:8790");
