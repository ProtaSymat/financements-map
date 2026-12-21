const cache = new Map<string, Promise<unknown>>();

export function getJson<T>(url: string): Promise<T> {
  let p = cache.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetchJson<T>(url);
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

const STORE = "financements-donnees-v1";
const MAX_AGE = 7 * 24 * 3600 * 1000;
const SAVED = "x-enregistre-le";
const storable = (url: string) => typeof caches !== "undefined" && /^https:\/\//.test(url) && !/geopf|wmts|geo\.api\.gouv/.test(url);

async function fromStore<T>(url: string): Promise<T | undefined> {
  if (!storable(url)) return undefined;
  try {
    const store = await caches.open(STORE);
    const hit = await store.match(url);
    if (!hit) return undefined;
    if (Date.now() - Number(hit.headers.get(SAVED) ?? 0) > MAX_AGE) {
      await store.delete(url);
      return undefined;
    }
    return (await hit.json()) as T;
  } catch {
    return undefined;
  }
}

function toStore(url: string, text: string) {
  if (!storable(url) || text.length > 8_000_000) return;
  caches
    .open(STORE)
    .then((store) => store.put(url, new Response(text, { headers: { "content-type": "application/json", [SAVED]: String(Date.now()) } })))
    .catch(() => undefined);
}

async function fetchJson<T>(url: string, attempt = 0): Promise<T> {
  if (attempt === 0) {
    const stored = await fromStore<T>(url);
    if (stored !== undefined) return stored;
  }
  const res = await fetch(url);
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    return fetchJson<T>(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const text = await res.text();
  const data = JSON.parse(text) as T;
  toStore(url, text);
  return data;
}

export function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export const dataUrl = (path: string) => `${import.meta.env.BASE_URL}data/${path}`;
