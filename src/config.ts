/** Seed queries, watch terms and every threshold, in one place so they can be tuned. */

/** Host products: each is searched alone and combined with every action below. */
export const HOSTS: string[] = ["chatgpt", "claude", "gemini", "grok", "notebooklm", "copilot", "perplexity", "deepseek", "meta ai", "muse", "claude duet", "codex", "claude code", "cursor", "antigravity", "opencode", "google flow", "veo", "sora", "google vids", "ai mode", "ai studio", "manus", "lovable", "kimi", "qwen", "mistral", "whatsapp", "youtube", "twitter", "instagram", "tiktok", "linkedin", "reddit", "discord", "twitch", "netflix", "spotify", "amazon", "shopify", "temu", "etsy", "ebay", "figma", "canva", "notion", "github", "gmail", "google docs", "google sheets", "google meet", "google maps", "google drive", "google calendar", "zoom", "slack", "teams", "telegram", "facebook", "threads", "bluesky", "pinterest", "substack", "medium", "upwork", "indeed", "stripe", "quickbooks", "salesforce", "hubspot", "jira", "trello", "airtable", "obsidian", "kindle", "udemy", "coursera", "duolingo", "chess.com", "roblox", "steam", "tradingview", "polymarket", "binance", "zillow", "airbnb", "booking", "vinted", "mercari", "rakuten", "shein", "aliexpress", "tiktok shop", "suno", "midjourney", "elevenlabs", "heygen", "kling", "runway", "hugging face", "ollama", "openrouter", "mcp", "agent"];

export const ACTIONS: string[] = ["export", "usage", "automation", "auto", "hide", "remove", "bulk", "download", "folders", "tracker", "translator", "watermark", "sidebar", "shortcuts", "counter", "summary", "to pdf", "to markdown", "scraper", "assistant", "helper", "enhancer", "manager", "search", "notifier", "dark mode", "wider", "timestamps", "voice", "ai"];

/** Terms checked every day whatever the detection finds. */
export const WATCH_TERMS: string[] = ["claude duet", "duet usage", "duet export", "openai dots", "chatgpt dots", "dots auto approve", "meta muse", "muse ai", "muse export", "muse to pdf", "muse folders", "muse auto approve", "muse usage", "hide ai mode", "remove google sidebar", "sound stickers", "whatsapp audio sticker", "chatgpt usage meter", "codex usage", "gemini usage", "antigravity", "google vids", "ai slop detector", "gpt-6.1", "gemini 4"];

/** Extra seed searches (added to the host x action list). */
export const EXTRA_TERMS: string[] = [];

export function seedQueries(): string[] {
  return [...new Set([...HOSTS, ...HOSTS.flatMap((h) => ACTIONS.map((a) => `${h} ${a}`)), ...EXTRA_TERMS])];
}

export const SCAN = {
  storeBase: "https://chromewebstore.google.com",
  minIds: 300_000, // fewer ids than this = incomplete sitemap, the run fails
  maxNew: 6000, // details read per day at most
  maxTerms: 400, // detected terms checked per day at most
  shardsPerBatch: 4,
  detailsPerBatch: 100,
  queriesPerBatch: 100,
  checksPerBatch: 50,
  connections: 4, // requests in flight per batch; scan.ts runs one batch at a time
  retries: 10, // tries per request (2026-12-17 Grant: max 10, 30 s apart)
  retryDelayMs: 30_000,
  keepRunsDays: 30,
  trendDays: 90,
};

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

export const OFF_LIMITS = ["download", "downloader", "drm", "audible", "vpn", "proxy", "adblock", "ad block", "crack",
  "cheat", "bot for", "scraper", "export followers", "bulk unfollow", "auto like", "auto follow"];
export const NEEDS_DEVICE = ["printer", "3d print", "makerworld", "bambu", "snapmaker", "anycubic", "creality", "flashforge",
  "elegoo", "qidi", "sovol", "smart tv", "router", "camera", "obd", "garmin", "fitbit"];
export const REJECTED_BY_OWNER = ["usage meter", "usage tracker", "token counter", "dots usage", "duet usage"];
