/**
 * Bun is the bundler: the Worker into dist/, the web app into public/, and the scan's page data
 * (DATA_DIR, default ./data: index/*.json and runs/<day>/*) into public/data/. Wrangler uploads them as they are.
 */
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const data = process.env.DATA_DIR ?? "data";
await rm("dist", { recursive: true, force: true });
await rm("public", { recursive: true, force: true });
await mkdir("public/data", { recursive: true });

const worker = await Bun.build({ entrypoints: ["src/index.ts"], outdir: "dist", target: "browser", format: "esm", minify: true, sourcemap: "linked" });
const web = await Bun.build({ entrypoints: ["web/app.ts"], outdir: "public", target: "browser", format: "esm", minify: true });
for (const r of [worker, web]) if (!r.success) { for (const l of r.logs) console.error(l); process.exit(1); }
await cp("web/index.html", "public/index.html");
await cp("web/app.css", "public/app.css");
for (const o of [...worker.outputs, ...web.outputs]) console.log(o.path.replace(process.cwd() + "/", ""), `${(o.size / 1024).toFixed(1)} KB`);

if (existsSync(join(data, "index"))) {
  await cp(join(data, "index"), "public/data/index", { recursive: true });
  if (existsSync(join(data, "runs"))) await cp(join(data, "runs"), "public/data/runs", { recursive: true });
  const days = existsSync(join(data, "runs")) ? await readdir(join(data, "runs")) : [];
  console.log(`data: ${days.length} day(s) from ${data}`);
} else {
  // no scan yet: the pages show "no runs yet"
  await mkdir("public/data/index", { recursive: true });
  await Bun.write("public/data/index/days.json", "{}");
  await Bun.write("public/data/index/terms.json", "{}");
  console.log(`data: none found in ${data}`);
}
