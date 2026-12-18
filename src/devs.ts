/**
 * Publishers: the extensions each one has in the catalog, and who launches in bulk.
 * The build writes this as /data/devs.json from catalog/items.json; the Publishers pages read it.
 * Only what the scan has read is here, so a publisher's older extensions are usually missing.
 */
import { DEVS } from "./config";
import type { CatalogItem } from "./types";

export interface Dev {
  id: string;
  name: string | null;
  /** launched in the last DEVS.days days */
  recent: number;
  /** many recent launches with almost no users: likely generated listings */
  bulk: boolean;
  items: { id: string; name: string; users: number; created: number | null }[];
}

export function devIndex(catalog: Iterable<CatalogItem>, now: number): Dev[] {
  const by = new Map<string, Dev>();
  for (const x of catalog) {
    if (!x.pub?.id) continue;
    const d = by.get(x.pub.id) ?? by.set(x.pub.id, { id: x.pub.id, name: null, recent: 0, bulk: false, items: [] }).get(x.pub.id)!;
    d.name ??= x.pub.name;
    d.items.push({ id: x.id, name: x.name, users: x.users ?? 0, created: x.created });
  }
  const out: Dev[] = [];
  for (const d of by.values()) {
    if (d.items.length < 2) continue;
    d.items.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
    const fresh = d.items.filter((i) => i.created && now - i.created <= DEVS.days * 86400);
    d.recent = fresh.length;
    const users = fresh.map((i) => i.users).sort((a, b) => a - b);
    d.bulk = fresh.length >= DEVS.bulkLaunches && users[Math.floor(users.length / 2)] < DEVS.bulkMedianUsers;
    out.push(d);
  }
  return out.sort((a, b) => b.recent - a.recent || b.items.length - a.items.length || (a.id < b.id ? -1 : 1));
}
