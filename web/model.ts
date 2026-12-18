/**
 * What the Terms page works on: one row per checked term, with a status, a 0–100 early score and a theme.
 * Everything here is derived in the browser from the day's judged.csv, as a stand-in until the scan
 * writes these fields itself. No DOM in this file, so the rules can be tested.
 */
import { HOSTS, JUDGE as J } from "../src/config";
import { daysLeft as clock } from "../src/record";

export const STATUSES = ["New", "Heating", "Crowded", "Taken", "Suspected spam", "Dormant"] as const;
export type Status = (typeof STATUSES)[number];

/** A term counts as New while its first entrant is at most this many days old. */
export const NEW_DAYS = 7;

export interface Term {
  term: string;
  status: Status;
  score: number;
  /** days since the first entrant launched */
  age: number;
  /** users the leader gained per day */
  pace: number;
  followerPace: number;
  entrants: number;
  leader: string;
  leaderUsers: number;
  /** relevant extensions with 10,000+ users */
  big: number;
  verdict: string;
  reasons: string;
  theme: string;
  /** set by markMoves: what changed since the previous scan */
  moved?: string;
}

/** RFC 4180 CSV -> rows of strings. */
export function parseCsv(t: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const num = (s: string | undefined) => {
  const v = Number(s);
  return Number.isFinite(v) ? v : 0;
};

/**
 * The same three parts as the scan's score (how early, leader growth, followers growing), but worked out
 * for every term: the scan gives 0 to anything it skips, which leaves nothing to sort or filter by.
 */
export function earlyScore(age: number, pace: number, followerPace: number, entrants: number): number {
  if (entrants <= 0) return 0;
  const early = (40 * Math.max(0, J.lateDays - age)) / J.lateDays;
  const growth = 40 * Math.min(pace / J.leaderPace, 1);
  const followers = entrants === 1 || followerPace >= J.followerPace ? 20 : 0;
  return Math.round(early + growth + followers);
}

export function statusOf(v: { big: number; reasons: string; entrants: number; age: number; pace: number }): Status {
  if (v.big > 0) return "Taken";
  if (v.reasons.startsWith("spam pattern")) return "Suspected spam";
  if (v.entrants <= 0 || v.reasons.startsWith("noise")) return "Dormant";
  if (v.reasons.startsWith("crowded") || v.entrants >= J.crowdedEntrants) return "Crowded";
  if (v.age <= NEW_DAYS) return "New";
  if (v.pace >= J.followerPace) return "Heating";
  return "Dormant";
}

const HOSTS_LONGEST_FIRST = [...HOSTS].sort((a, b) => b.length - a.length);

/** The product a term is about (the longest known product name in it), or "Other". */
export function themeOf(term: string): string {
  const t = ` ${term.toLowerCase()} `;
  for (const h of HOSTS_LONGEST_FIRST) if (t.includes(` ${h} `)) return h;
  return "Other";
}

/** judged.csv text -> terms. Unknown or missing columns read as 0 / "". */
export function termsFromCsv(text: string): Term[] {
  const rows = parseCsv(text);
  const head = rows.shift() ?? [];
  const col = (r: string[], k: string) => r[head.indexOf(k)] ?? "";
  return rows.filter((r) => col(r, "term")).map((r) => {
    const leader = col(r, "leader");
    const m = leader.match(/^(.*) \((\d+), -?\d+d\)$/);
    const age = num(col(r, "wave_days")), pace = num(col(r, "leader_pace")), followerPace = num(col(r, "best_follower_pace"));
    const entrants = num(col(r, "entrants")), big = num(col(r, "n_10k_plus")), reasons = col(r, "reasons");
    return {
      term: col(r, "term"), verdict: col(r, "verdict"), reasons, age, pace, followerPace, entrants, big,
      leader: m ? m[1] : leader, leaderUsers: m ? num(m[2]) : num(col(r, "max_users_relevant")),
      score: earlyScore(age, pace, followerPace, entrants),
      status: statusOf({ big, reasons, entrants, age, pace }),
      theme: themeOf(col(r, "term")),
    };
  });
}

/** Note on each term what changed since the previous scan: first time checked, or a different status. */
export function markMoves(today: Term[], previous: Term[] | null): Term[] {
  if (!previous) return today;
  const was = new Map(previous.map((t) => [t.term, t.status]));
  return today.map((t) => {
    const p = was.get(t.term);
    const moved = p === undefined ? "First checked today" : p !== t.status ? `Was ${p} yesterday` : undefined;
    return moved ? { ...t, moved } : t;
  });
}

// ---------------------------------------------------------------- in plain words

/** Days left before the scan's rules call a term late; 0 when it already is, null when nobody has entered. */
export const daysLeft = (t: Pick<Term, "age" | "entrants" | "pace" | "leaderUsers">) => (t.entrants > 0 ? clock(t.age, t.leaderUsers, t.pace).days : null);

const plural = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * One term in two short sentences a newcomer can read without knowing the columns:
 * what is there now, and how much time is left.
 */
export function plain(t: Term): { now: string; window: string } {
  if (t.entrants <= 0) return { now: "No new extension uses this term in its name yet.", window: "Nothing to measure: either nobody has moved, or there is no demand." };
  const pace = Math.round(t.pace);
  const now = `First appeared ${plural(t.age, "day")} ago. ${plural(t.entrants, "extension")} so far; the biggest has ${plural(Math.round(t.leaderUsers), "user")}` +
    (pace > 0 ? ` and gains about ${pace.toLocaleString("en-US")} a day.` : ".");
  const left = daysLeft(t)!;
  const window = t.status === "Taken" ? "Taken: an extension with 10,000+ users already owns this term."
    : t.status === "Suspected spam" ? "Looks like spam: many near-identical extensions with almost no users."
    : t.status === "Crowded" ? "Crowded: ten or more extensions already share this term."
    : left > 0 ? `About ${plural(left, "day")} left to be early.`
    : "Past the early window: later copies of a term usually stay small.";
  return { now, window };
}

/** A scan day with its terms, newest day first when passed to pickToday. */
export interface DayTerms { day: string; terms: Term[] }
export interface Pick3 extends Term { day: string; open: boolean; fits: boolean }

/** What a visitor said about themselves on the home page. Every field has an "any" value, the default. */
export interface Prefs {
  /** products they know (themes); empty = any */
  themes: string[];
  /** how long they need to build, as the days that must be left: 0 = any */
  needDays: number;
  /** the most extensions they are willing to be up against: Infinity = any */
  maxRivals: number;
}
export const NO_PREFS: Prefs = { themes: [], needDays: 0, maxRivals: Infinity };
export const hasPrefs = (p: Prefs) => p.themes.length > 0 || p.needDays > 0 || Number.isFinite(p.maxRivals);
export const fitsPrefs = (t: Term, p: Prefs) =>
  (!p.themes.length || p.themes.includes(t.theme)) && (daysLeft(t) ?? 0) >= p.needDays && t.entrants <= p.maxRivals;

/** Prefs to and from the text kept in the browser. Anything unreadable becomes "any". */
export const prefsToText = (p: Prefs) => JSON.stringify({ t: p.themes, d: p.needDays, r: Number.isFinite(p.maxRivals) ? p.maxRivals : null });
export function prefsFromText(s: string | null): Prefs {
  try {
    const o = JSON.parse(s ?? "") as { t?: unknown; d?: unknown; r?: unknown };
    return {
      themes: Array.isArray(o.t) ? o.t.filter((x): x is string => typeof x === "string") : [],
      needDays: typeof o.d === "number" && o.d > 0 ? o.d : 0,
      maxRivals: typeof o.r === "number" && o.r >= 0 ? o.r : Infinity,
    };
  } catch {
    return { ...NO_PREFS };
  }
}

/**
 * The terms most worth building right now: still inside the early window, not taken, crowded or spam,
 * best score first. The newest scan is used first; older scans only fill the places it leaves empty,
 * and only then terms whose window has closed. With prefs, terms that fit them are taken first, from
 * any scan, within the open ones and again within the closed ones, and are marked; an open term still
 * comes before a closed one, and the rest fill what is left, so prefs never leave the list empty.
 */
export function pickToday(days: DayTerms[], n = 3, prefs: Prefs = NO_PREFS): Pick3[] {
  const buildable = (t: Term) => t.entrants > 0 && (t.status === "New" || t.status === "Heating");
  const wanted = hasPrefs(prefs), fit = (t: Term) => wanted && fitsPrefs(t, prefs);
  const out: Pick3[] = [];
  const take = (open: boolean, onlyFit: boolean) => {
    if (out.length >= n) return;
    const seen = new Set(out.map((t) => t.term));
    for (const { day, terms } of days) {
      for (const t of terms.filter((t) => buildable(t) && (daysLeft(t)! > 0) === open && (!onlyFit || fit(t))).sort((a, b) => b.score - a.score)) {
        if (out.length >= n) return;
        if (!seen.has(t.term)) { seen.add(t.term); out.push({ ...t, day, open, fits: fit(t) }); }
      }
      // a term seen on a newer day is not offered again from an older one, whatever became of it
      for (const t of terms) seen.add(t.term);
    }
  };
  if (wanted) take(true, true);
  take(true, false);
  if (wanted) take(false, true);
  take(false, false);
  return out;
}

// ---------------------------------------------------------------- filters

/** A box on the map, in the data's own units so it reads as a rule and survives in a link. */
export interface Brush { ageMin: number; ageMax: number; paceMin: number; paceMax: number }

export interface Filters {
  status: Status[];
  min: number;
  q: string;
  theme: string;
  brush: Brush | null;
}

export const DEFAULT_STATUS: Status[] = ["New", "Heating", "Crowded", "Taken"];
export const noFilters = (): Filters => ({ status: [...DEFAULT_STATUS], min: 0, q: "", theme: "", brush: null });
export const SWEET_SPOT: Brush = { ageMin: 0, ageMax: J.lateDays, paceMin: J.followerPace, paceMax: Infinity };

export const inBrush = (t: Term, b: Brush | null) =>
  !b || (t.age >= b.ageMin && t.age <= b.ageMax && t.pace >= b.paceMin && t.pace <= b.paceMax);

/** Every filter except the map box: the dots the map draws. */
export function applyBase(terms: Term[], f: Filters): Term[] {
  const q = f.q.trim().toLowerCase();
  return terms.filter((t) => f.status.includes(t.status) && t.score >= f.min && (!f.theme || t.theme === f.theme) && (!q || t.term.includes(q)));
}

export const apply = (terms: Term[], f: Filters) => applyBase(terms, f).filter((t) => inBrush(t, f.brush));

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Filters -> the query string that reproduces them. Defaults are left out, so a plain link stays plain. */
export function toQuery(f: Filters, p = new URLSearchParams()): URLSearchParams {
  for (const k of ["status", "min", "q", "theme", "box"]) p.delete(k);
  const same = f.status.length === DEFAULT_STATUS.length && DEFAULT_STATUS.every((s) => f.status.includes(s));
  if (!same) p.set("status", STATUSES.filter((s) => f.status.includes(s)).map((s) => STATUSES.indexOf(s)).join("") || "-");
  if (f.min > 0) p.set("min", String(f.min));
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.theme) p.set("theme", f.theme);
  if (f.brush) p.set("box", [f.brush.ageMin, f.brush.ageMax, f.brush.paceMin, Number.isFinite(f.brush.paceMax) ? f.brush.paceMax : ""].map((v) => (v === "" ? "" : r1(v as number))).join("~"));
  return p;
}

export function fromQuery(p: URLSearchParams): Filters {
  const f = noFilters();
  const st = p.get("status");
  if (st !== null) f.status = [...st].map((c) => STATUSES[Number(c)]).filter((s): s is Status => s !== undefined);
  f.min = Math.max(0, Math.min(100, num(p.get("min") ?? "0")));
  f.q = p.get("q") ?? "";
  f.theme = p.get("theme") ?? "";
  const box = p.get("box")?.split("~");
  if (box && box.length === 4) {
    const [a0, a1, p0] = box.slice(0, 3).map(num);
    f.brush = { ageMin: a0, ageMax: a1, paceMin: p0, paceMax: box[3] === "" ? Infinity : num(box[3]) };
  }
  return f;
}

/** The box in words. */
export function brushText(b: Brush): string {
  const age = b.ageMin > 0 ? `first entrant ${r1(b.ageMin)}–${r1(b.ageMax)} days ago` : `first entrant at most ${r1(b.ageMax)} days ago`;
  const pace = Number.isFinite(b.paceMax) ? `leader gaining ${r1(b.paceMin)}–${r1(b.paceMax)} users a day` : `leader gaining at least ${r1(b.paceMin)} users a day`;
  return `${age}, ${pace}`;
}

// ---------------------------------------------------------------- paging

export const PAGE_SIZES = [25, 50, 100] as const;

/** Which rows page `page` (from 0) holds: rows [from, to). A page past the end becomes the last page. */
export function pageOf(total: number, page: number, size: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.max(0, Math.min(Math.floor(page) || 0, pages - 1));
  return { page: p, pages, from: Math.min(p * size, total), to: Math.min((p + 1) * size, total) };
}

// ---------------------------------------------------------------- more like this

/**
 * How much a term resembles the reference today, 0–100: leader growth (log scale), number of entrants
 * and age. A plain distance, not a model.
 */
export function similarity(t: Term, ref: Term): number {
  const d = 28 * Math.abs(Math.log10((t.pace + 1) / (ref.pace + 1))) + 6 * Math.abs(t.entrants - ref.entrants) + 1.2 * Math.abs(t.age - ref.age);
  return Math.max(0, Math.min(100, Math.round(100 - d)));
}

export function mostSimilar(terms: Term[], ref: Term, n = 20): (Term & { match: number })[] {
  return terms.filter((t) => t.term !== ref.term && t.entrants > 0).map((t) => ({ ...t, match: similarity(t, ref) }))
    .sort((a, b) => b.match - a.match || b.score - a.score).slice(0, n);
}
