/** One extension as read from a store page (search, detail). `created` is in seconds since the epoch. */
export interface Item {
  id: string;
  name: string;
  rating: number | null;
  nr: number | null;
  desc?: string | null;
  site: string | null;
  cat: string | null;
  users: number | null;
  created: number | null;
}

/** One extension on page 1 of a search, as the checks keep it. */
export interface Row {
  name: string;
  users: number;
  age: number | null;
  rel: boolean;
  reln: boolean;
  site: string | null;
}

/** Page-1 statistics for one term. */
export interface Stat {
  q: string;
  n: number;
  n_rel: number;
  max_rel: number;
  big_rel: number;
  max_all: number;
  n_new: number;
  new_users: number;
  new_max: number;
  min_age: number | null;
  rows: Row[];
}

export type VerdictKind = "GO" | "WATCH" | "SKIP";

export interface Verdict {
  verdict: VerdictKind;
  score: number;
  term: string;
  reasons: string;
  wave_days: number;
  newest_days: number | null;
  entrants: number;
  leader: string;
  leader_pace: number;
  best_follower_pace: number;
  max_users_relevant: number;
  n_10k_plus: number;
}

/** A candidate term found by the detection step. */
export interface Candidate {
  term: string;
  n_new: number;
  n_old: number;
  users: number;
  top: number;
  first_days_ago: number;
  last_days_ago: number;
  examples: string[];
}

export interface DayMeta {
  new: number; gone: number; ids: number; fresh: number; checked: number; go: number; watch: number; skip: number;
  top: string; prev: string; sweepErrors: number; checkErrors: number;
}
/** What the day page shows: everything it needs in one small file. */
export interface DayData {
  day: string;
  meta: DayMeta;
  cats: [string, number][];
  verdicts: Verdict[]; // GO and WATCH, plus the 30 best SKIPs for context
  entrants: Record<string, { name: string; users: number; age: number }[]>;
}
/** index/terms.json: term -> day -> [entrants, users of entrants, leader users, 10k+ on page 1, verdict letter, score]. */
export type TermIndex = Record<string, Record<string, [number, number, number, number, string, number]>>;

