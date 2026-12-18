/** Parsing Chrome Web Store pages: the data sits in AF_initDataCallback JSON blobs, not in the markup. */
import type { Item } from "./types";

const BLOB = /AF_initDataCallback\(\{key: '(ds:\d+)'[\s\S]*?data:([\s\S]*?), sideChannel: \{\}\}\);/g;
const ID = /^[a-p]{32}$/;

export function blobs(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(BLOB)) {
    try {
      out.push(JSON.parse(m[2]));
    } catch {
      /* not JSON: skip */
    }
  }
  return out;
}

function walk(o: unknown, acc: Map<string, Item>): void {
  if (!Array.isArray(o)) return;
  if (o.length > 15 && typeof o[0] === "string" && ID.test(o[0]) && typeof o[2] === "string") {
    const c11 = o.length > 11 && Array.isArray(o[11]) && o[11].length ? o[11][0] : null;
    const c17 = o.length > 17 && Array.isArray(o[17]) && o[17].length ? o[17][0] : null;
    acc.set(o[0], {
      id: o[0],
      name: o[2],
      rating: o[3] ?? null,
      nr: o[4] ?? null,
      desc: o[6] ?? null,
      site: o[7] ?? null,
      cat: typeof c11 === "string" ? c11 : null,
      users: typeof o[14] === "number" ? o[14] : null,
      created: typeof c17 === "number" ? c17 : null,
    });
    return;
  }
  for (const x of o) walk(x, acc);
}

/** Every extension record found in a page, by id. */
export function parseItems(html: string): Map<string, Item> {
  const acc = new Map<string, Item>();
  for (const b of blobs(html)) walk(b, acc);
  return acc;
}

/** [id, slug] of every extension listed in one sitemap shard. The slug is the start of the name (see slugName). */
export function shardEntries(xml: string): [string, string][] {
  return [...xml.matchAll(/<loc>https:\/\/chromewebstore\.google\.com\/detail\/([^/<]*)\/([a-p]{32})<\/loc>/g)].map((m) => [m[2], m[1]]);
}

/** The sitemap cuts the name in a URL at this many characters. */
export const SLUG_MAX = 25;

/** A sitemap slug as words: "voice-input-for-claude-ch" -> "voice input for claude". A last word that may be cut is dropped. */
export function slugName(slug: string): string {
  let s = slug;
  try {
    s = decodeURIComponent(slug);
  } catch {
    /* keep as it is */
  }
  const words = s.toLowerCase().split("-").filter(Boolean);
  if ([...s].length >= SLUG_MAX) words.pop();
  return words.join(" ");
}

/** Shard URLs listed in the sitemap index. */
export function shardUrls(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replaceAll("&amp;", "&"));
}
