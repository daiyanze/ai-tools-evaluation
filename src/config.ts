/** Watch terms and every threshold, in one place so they can be tuned. */

/** Well-known host products. The Terms page groups terms by them; the scan itself does not use this list. */
export const HOSTS: string[] = ["chatgpt", "claude", "gemini", "grok", "notebooklm", "copilot", "perplexity", "deepseek", "meta ai", "muse", "claude duet", "codex", "claude code", "cursor", "antigravity", "opencode", "google flow", "veo", "sora", "google vids", "ai mode", "ai studio", "manus", "lovable", "kimi", "qwen", "mistral", "whatsapp", "youtube", "twitter", "instagram", "tiktok", "linkedin", "reddit", "discord", "twitch", "netflix", "spotify", "amazon", "shopify", "temu", "etsy", "ebay", "figma", "canva", "notion", "github", "gmail", "google docs", "google sheets", "google meet", "google maps", "google drive", "google calendar", "zoom", "slack", "teams", "telegram", "facebook", "threads", "bluesky", "pinterest", "substack", "medium", "upwork", "indeed", "stripe", "quickbooks", "salesforce", "hubspot", "jira", "trello", "airtable", "obsidian", "kindle", "udemy", "coursera", "duolingo", "chess.com", "roblox", "steam", "tradingview", "polymarket", "binance", "zillow", "airbnb", "booking", "vinted", "mercari", "rakuten", "shein", "aliexpress", "tiktok shop", "suno", "midjourney", "elevenlabs", "heygen", "kling", "runway", "hugging face", "ollama", "openrouter", "mcp", "agent"];

/** Terms checked every day whatever the detection finds. */
export const WATCH_TERMS: string[] = ["claude duet", "duet usage", "duet export", "openai dots", "chatgpt dots", "dots auto approve", "meta muse", "muse ai", "muse export", "muse to pdf", "muse folders", "muse auto approve", "muse usage", "hide ai mode", "remove google sidebar", "sound stickers", "whatsapp audio sticker", "chatgpt usage meter", "codex usage", "gemini usage", "antigravity", "google vids", "ai slop detector", "gpt-6.1", "gemini 4"];

/**
 * Extensions built from a term found here. The scan reads each one's page every day and keeps its
 * user count (index/wins.json); the Wins page shows them. `term` is the term it was built for.
 */
export const BUILT: { id: string; term: string; note?: string }[] = [];

/** How the scan names itself to the store. */
export const USER_AGENT = "nichedawn/0.2 (+https://github.com/daiyanze/nichedawn)";

export const SCAN = {
  storeBase: "https://chromewebstore.google.com",
  minIds: 300_000, // fewer ids than this = incomplete sitemap, the run fails
  maxNew: 6000, // details read per day at most
  maxTerms: 400, // detected terms checked per day at most
  shardsPerBatch: 4,
  detailsPerBatch: 100,
  matchCap: 60, // extensions read per term at most (newest known first)
  connections: 4, // requests in flight per batch; scan.ts runs one batch at a time
  retries: 10, // tries per request (2026-12-17 Grant: max 10, 30 s apart)
  retryDelayMs: 30_000,
  keepRunsDays: 30,
  trendDays: 100, // history kept per term; must cover the last RECORD checkpoint
};

/**
 * The rolling re-read (see refresh.ts): every extension once per cycleDays, the ones launched within
 * recentDays once per recentCycleDays. Bounded so it can never cost the day its results: at most max pages
 * and maxMinutes, two tries a page, and it stops when a batch mostly fails.
 */
export const REFRESH = { cycleDays: 30, recentCycleDays: 7, recentDays: 90, max: 25_000, maxMinutes: 45, tries: 2 };

/** Verdict thresholds (see judge.ts for where each one comes from). */
export const JUDGE = {
  takenUsers: 10000,
  freshDays: 4,
  lateDays: 14,
  lateLeader: 1000,
  leaderPace: 100,
  followerPace: 10,
  spamMinEntrants: 8,
  spamMedianUsers: 20,
  crowdedEntrants: 10,
  crowdedLeader: 3000,
  minSignalUsers: 300,
};

/** Openings (see gaps.ts): the biggest extension of a term must have this many users; "stale" is this long without
 * an update; "low rating" is a rating under lowRating from at least minRatings ratings. */
export const GAP = { minUsers: 1000, staleDays: 365, lowRating: 3.5, minRatings: 10 };

/** The track record (see record.ts): flagged terms are checked again at these ages (days), at most
 * followUpsPerDay a day; the payoff table counts only waves and entrants at least settledDays old. */
export const RECORD = {
  checkpoints: [7, 30, 90],
  graceDays: 7,
  followUpsPerDay: 60,
  settledDays: 7,
  lagBands: [[0, 1], [2, 4], [5, 14], [15, null]] as [number, number | null][],
};

/** Publishers (see devs.ts): the window for "recent", and what counts as launching in bulk. */
export const DEVS = { days: 30, bulkLaunches: 5, bulkMedianUsers: 20 };

/** The instant check (see live.ts). */
export const CHECK = { maxWords: 6, maxChars: 60, connections: 6, cacheSeconds: 86400, rows: 12 };

export const OFF_LIMITS = ["download", "downloader", "drm", "audible", "vpn", "proxy", "adblock", "ad block", "crack",
  "cheat", "bot for", "scraper", "export followers", "bulk unfollow", "auto like", "auto follow"];
export const NEEDS_DEVICE = ["printer", "3d print", "makerworld", "bambu", "snapmaker", "anycubic", "creality", "flashforge",
  "elegoo", "qidi", "sovol", "smart tv", "router", "camera", "obd", "garmin", "fitbit"];
