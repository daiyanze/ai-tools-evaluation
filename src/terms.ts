/** Find terms concentrated in recently launched extensions. */
import type { Candidate, Item } from "./types";

const STOP = new Set(
  "for the and with your to of in on by a an ai - & pro free extension chrome tool tools new best easy simple app web browser online page tab".split(" "),
);
const SPAM = ["theme", "wallpaper", "new tab", "vpn", "adblock", "ad block", "game", "hd "];
const CATS = new Set(["productivity", "make_chrome_yours", "lifestyle"]);

export function grams(name: string | null): Set<string> {
  const t = (name ?? "").toLowerCase().match(/[a-z0-9][a-z0-9.]*/g) ?? [];
  const g = new Set(t.filter((w) => !STOP.has(w) && w.length > 3));
  for (const k of [2, 3]) {
    for (let i = 0; i + k <= t.length; i++) {
      const w = t.slice(i, i + k);
      if (STOP.has(w[0]) || STOP.has(w[k - 1])) continue;
      g.add(w.join(" "));
    }
  }
  return g;
}

/**
 * `oldCounts`: how many older extensions carry each term, counted elsewhere (the whole store's names);
 * added to the old ones found in `its`.
 */
export function find(its: Item[], now = Date.now() / 1000, newDays = 45, oldDays = 90, minItems = 3, oldCounts?: Map<string, number>): Candidate[] {
  const old = new Map<string, number>(oldCounts);
  const neu = new Map<string, Item[]>();
  for (const x of its) {
    if (!x.created) continue;
    const n = (x.name ?? "").toLowerCase();
    if (SPAM.some((s) => n.includes(s))) continue;
    if (!CATS.has((x.cat ?? "").split("/")[0])) continue;
    const age = (now - x.created) / 86400;
    const g = grams(x.name);
    if (age > oldDays) for (const k of g) old.set(k, (old.get(k) ?? 0) + 1);
    else if (age <= newDays) for (const k of g) (neu.get(k) ?? neu.set(k, []).get(k)!).push(x);
  }
  const res: Candidate[] = [];
  for (const [k, v] of neu) {
    const pubs = new Set(v.map((a) => a.site || a.id));
    const o = old.get(k) ?? 0;
    if (v.length >= minItems && pubs.size >= Math.min(3, minItems) && o <= v.length / 3) {
      const ages = v.map((a) => Math.trunc((now - a.created!) / 86400)).sort((a, b) => a - b);
      res.push({
        term: k,
        n_new: v.length,
        n_old: o,
        users: v.reduce((s, a) => s + (a.users ?? 0), 0),
        top: Math.max(...v.map((a) => a.users ?? 0)),
        first_days_ago: ages[ages.length - 1],
        last_days_ago: ages[0],
        examples: [...v].sort((a, b) => (b.users ?? 0) - (a.users ?? 0)).slice(0, 3).map((a) => a.name.slice(0, 60)),
      });
    }
  }
  res.sort((a, b) => b.users - a.users || b.n_new - a.n_new);
  return res;
}
