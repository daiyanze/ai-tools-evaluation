/** Where the scan keeps its files: R2 on Cloudflare, a folder when run locally (scripts/local.ts). */
export interface Store {
  getText(key: string): Promise<string | null>;
  putText(key: string, text: string, contentType?: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
  delete(keys: string[]): Promise<void>;
}

export class R2Store implements Store {
  constructor(private b: R2Bucket) {}

  async getText(key: string) {
    const o = await this.b.get(key);
    return o ? o.text() : null;
  }

  async putText(key: string, text: string, contentType = "text/plain; charset=utf-8") {
    await this.b.put(key, text, { httpMetadata: { contentType } });
  }

  async list(prefix: string) {
    const keys: string[] = [];
    let cursor: string | undefined;
    do {
      const r = await this.b.list({ prefix, cursor, limit: 1000 });
      keys.push(...r.objects.map((o) => o.key));
      cursor = r.truncated ? r.cursor : undefined;
    } while (cursor);
    return keys;
  }

  async delete(keys: string[]) {
    for (let i = 0; i < keys.length; i += 1000) await this.b.delete(keys.slice(i, i + 1000));
  }
}

export async function getJson<T>(s: Store, key: string, fallback: T): Promise<T> {
  const t = await s.getText(key);
  return t === null ? fallback : (JSON.parse(t) as T);
}

export async function putJson(s: Store, key: string, v: unknown) {
  await s.putText(key, JSON.stringify(v), "application/json");
}
