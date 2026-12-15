"""Judge each scanned term: GO (start building now), WATCH (look by hand) or SKIP, with the reasons.

The rules come from what was observed in the store in 2026-11/12:
- Timing decides. On the WhatsApp sound-sticker wave, extensions published on day 0 to 1 reached
  6,000 to 30,000 users in about two weeks; ones 4+ days late stayed under 110. "Remove Google
  Sidebar" (9 days after the feature) got 4,000 in 15 days; later copies got 8 to 17.
- A relevant extension with 10,000+ users on page 1 means the term is taken.
- If followers cannot grow, the wave is closed even when the leader is big
  ("MakerWorld to <printer>": leader 5,000 in 50 days, followers 2 to 61 users after 3 to 11 days).
- Many new entrants with almost no users is generated spam (bank statement, wcag 2.2, table list).
- A crowded category is late (usage meters: about ten each, top 3,000 to 5,000).
- Some categories are off-limits: downloaders, DRM, social exports (terms of service risk), VPN/ad block.
- Things the owner cannot test (hardware, a specific printer) need a human decision.

Usage: python3 judge.py page1.json [out.csv]   (also imported by scan.py)
"""
import sys, json, csv, os, re

# thresholds, all in one place so they can be tuned
TAKEN_USERS = 10000        # a relevant extension this big on page 1 = taken
FRESH_DAYS = 4             # enter within this many days of the first entrant (day 0-1 won, 4+ days late lost)
LATE_DAYS = 14             # past this, a wave is late even if nobody has 1,000 users yet
LATE_LEADER = 1000         # past FRESH_DAYS, a leader this big means newcomers stay small
LEADER_PACE = 100          # users/day of the leader that shows real demand (WhatsApp ~375, sidebar ~330)
FOLLOWER_PACE = 10         # users/day a follower needs to show the wave is still open
SPAM_MIN_ENTRANTS = 8      # many entrants ...
SPAM_MEDIAN_USERS = 20     # ... with a median below this = generated spam
CROWDED_ENTRANTS = 10      # this many entrants ...
CROWDED_LEADER = 3000      # ... and a leader this big = crowded category
MIN_SIGNAL_USERS = 300     # total users of new entrants needed before a term counts as demand

OFF_LIMITS = ["download", "downloader", "drm", "audible", "vpn", "proxy", "adblock", "ad block", "crack",
              "cheat", "bot for", "scraper", "export followers", "bulk unfollow", "auto like", "auto follow"]
NEEDS_DEVICE = ["printer", "3d print", "makerworld", "bambu", "snapmaker", "anycubic", "creality", "flashforge",
                "elegoo", "qidi", "sovol", "smart tv", "router", "camera", "obd", "garmin", "fitbit"]
REJECTED_BY_OWNER = ["usage meter", "usage tracker", "token counter", "dots usage", "duet usage"]


def entrants(s, max_age=120):
    """Relevant page-1 extensions launched in the last max_age days, biggest first."""
    return sorted([r for r in s["rows"] if r["rel"] and r["age"] is not None and r["age"] <= max_age],
                  key=lambda r: -r["users"])


def pace(r):
    return r["users"] / max(r["age"], 1)


def has(term, words):
    t = " " + term.lower() + " "
    return [w for w in words if (" " + w in t) or (w in t and " " in w)]


def judge(s):
    """Return dict(verdict, score, reasons, wave_days, leader, best_follower_pace)."""
    q = s["q"]
    ents = entrants(s)
    users = [r["users"] for r in ents]
    wave_days = max([r["age"] for r in ents] or [0])
    newest = min([r["age"] for r in ents] or [None], key=lambda v: 9e9 if v is None else v)
    leader = ents[0] if ents else None
    followers = ents[1:]
    fpace = max([pace(r) for r in followers] or [0])
    lpace = pace(leader) if leader else 0
    reasons = []

    def out(verdict, score):
        return dict(verdict=verdict, score=round(score, 1), reasons="; ".join(reasons), wave_days=wave_days,
                    newest_days=newest, leader=(f"{leader['name'][:50]} ({leader['users']}, {leader['age']}d)" if leader else ""),
                    leader_pace=round(lpace, 1), best_follower_pace=round(fpace, 1), entrants=len(ents))

    # hard stops
    hit = has(q, OFF_LIMITS)
    if hit:
        reasons.append("off-limits category: " + ", ".join(hit))
        return out("SKIP", 0)
    if s["big_rel"] > 0:
        reasons.append(f"taken: {s['big_rel']} relevant extension(s) with {TAKEN_USERS}+ users on page 1")
        return out("SKIP", 0)
    if not ents:
        reasons.append("no new relevant entrants: no sign of a wave")
        return out("SKIP", 0)
    if len(ents) >= SPAM_MIN_ENTRANTS and sorted(users)[len(users) // 2] < SPAM_MEDIAN_USERS:
        reasons.append(f"spam pattern: {len(ents)} entrants, median users {sorted(users)[len(users) // 2]}")
        return out("SKIP", 0)
    if len(ents) >= CROWDED_ENTRANTS and users[0] >= CROWDED_LEADER:
        reasons.append(f"crowded: {len(ents)} entrants, leader {users[0]}")
        return out("SKIP", 0)
    if sum(users) < MIN_SIGNAL_USERS and wave_days > LATE_DAYS:
        reasons.append(f"no demand: new entrants total {sum(users)} users after {wave_days} days")
        return out("SKIP", 0)

    # timing: the window closes fast
    if wave_days > FRESH_DAYS and users[0] >= LATE_LEADER:
        reasons.append(f"late: first entrant {wave_days} days ago and the leader already has {users[0]}")
        return out("SKIP", 0)
    if wave_days > LATE_DAYS:
        reasons.append(f"late: first entrant {wave_days} days ago")
        return out("SKIP", 0)
    if followers and fpace < FOLLOWER_PACE and wave_days > FRESH_DAYS:
        reasons.append(f"followers stuck ({fpace:.1f}/day)")
        return out("SKIP", 0)

    # score what is left: freshness + leader pace + room for followers
    score = 40.0 * max(0, (LATE_DAYS - wave_days)) / LATE_DAYS
    reasons.append(f"first entrant {wave_days} days ago")
    score += 40 * min(lpace / LEADER_PACE, 1)
    reasons.append(f"leader {users[0]} users, {lpace:.0f}/day")
    if not followers:
        score += 20
        reasons.append("no follower yet")
    elif fpace >= FOLLOWER_PACE:
        score += 20
        reasons.append(f"followers grow too ({fpace:.0f}/day)")

    if wave_days <= FRESH_DAYS and (lpace >= LEADER_PACE or sum(users) >= MIN_SIGNAL_USERS):
        verdict = "GO"
    elif score >= 30:
        verdict = "WATCH"
    else:
        verdict = "SKIP"
        reasons.append("weak signal")
    hit = has(q, NEEDS_DEVICE)
    if hit and verdict == "GO":
        verdict = "WATCH"
        reasons.append("needs a device to test: " + ", ".join(hit))
    hit = has(q, REJECTED_BY_OWNER)
    if hit and verdict == "GO":
        verdict = "WATCH"
        reasons.append("owner passed on this kind before: " + ", ".join(hit))
    return out(verdict, score)


ORDER = {"GO": 0, "WATCH": 1, "SKIP": 2}
COLS = ["verdict", "score", "term", "reasons", "wave_days", "newest_days", "entrants", "leader", "leader_pace",
        "best_follower_pace", "max_users_relevant", "n_10k_plus"]


def judge_all(page1):
    rows = []
    for s in page1:
        j = judge(s)
        j.update(term=s["q"], max_users_relevant=s["max_rel"], n_10k_plus=s["big_rel"])
        rows.append(j)
    rows.sort(key=lambda r: (ORDER[r["verdict"]], -r["score"]))
    return rows


def write_csv(rows, path):
    with open(path, "w", newline="", encoding="utf8") as f:
        w = csv.DictWriter(f, fieldnames=COLS, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    rows = judge_all(json.load(open(sys.argv[1], encoding="utf8")))
    if len(sys.argv) > 2:
        write_csv(rows, sys.argv[2])
    for r in rows:
        print(f"{r['verdict']:5} {r['score']:5} {r['term'][:32]:32} {r['reasons'][:110]}")
