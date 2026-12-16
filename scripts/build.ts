/** Bun is the bundler: the Worker into dist/, the web app into public/. Wrangler uploads them as they are. */
import { cp, mkdir, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await rm("public", { recursive: true, force: true });
await mkdir("public", { recursive: true });

const worker = await Bun.build({
  entrypoints: ["src/index.ts"],
  outdir: "dist",
  target: "browser",
  format: "esm",
  minify: true,
  sourcemap: "linked",
  external: ["cloudflare:*"],
});
const web = await Bun.build({ entrypoints: ["web/app.ts"], outdir: "public", target: "browser", format: "esm", minify: true });
for (const r of [worker, web]) if (!r.success) { for (const l of r.logs) console.error(l); process.exit(1); }
await cp("web/index.html", "public/index.html");
await cp("web/app.css", "public/app.css");
for (const o of [...worker.outputs, ...web.outputs]) console.log(o.path.replace(process.cwd() + "/", ""), `${(o.size / 1024).toFixed(1)} KB`);
