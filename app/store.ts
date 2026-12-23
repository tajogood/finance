const keys = {
  ipo: "larix.ipo.v1",
  models: "lf-public-models",
  work: "lf-public-work",
  favorites: "lf-public-favorites",
};
type Kind = keyof typeof keys;
type Entry = { rev: number; at: number; data: string };
const kinds = Object.keys(keys) as Kind[];
let remote: Partial<Record<Kind, Entry>> = {};
export let revisions: Entry[] = [];
export let online = false,
  operator = false;
export let status = "기록 불러오는 중…";
const headers = { "X-Larix": "1", "Content-Type": "application/json" };
const queues = new Map<Kind, Promise<void>>();
const failed = new Map<Kind, string>();
function emit() {
  status =
    failed.values().next().value || (queues.size ? "저장 중…" : "서버 저장");
  window.dispatchEvent(new Event("lf-sync"));
}
export function loadData(k: Kind) {
  return JSON.parse(remote[k]?.data || "null");
}
export function legacyBackup() {
  try {
    const prior = kinds.filter(
      (k) => localStorage.getItem(keys[k]) && !remote[k],
    );
    if (!prior.length) return null;
    return new File(
      [
        JSON.stringify(
          Object.fromEntries(
            prior.map((k) => [k, JSON.parse(localStorage.getItem(keys[k])!)]),
          ),
        ),
      ],
      "Larix.json",
    );
  } catch {
    return null;
  }
}
export async function boot() {
  const r = await fetch("/api/storage", {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error();
  const result = (await r.json()) as {
    entries: typeof remote;
    history: Entry[];
    operator: boolean;
  };
  if (!result.entries || !Array.isArray(result.history)) throw Error();
  remote = result.entries;
  operator = result.operator;
  revisions = result.history;
  online = true;
  emit();
}
export function storeData(k: Kind, value: unknown): Promise<void> {
  const data = JSON.stringify(value);
  if (!queues.has(k) && remote[k]?.data === data && !failed.has(k))
    return Promise.resolve();
  const previous = queues.get(k) || Promise.resolve();
  const task = previous
    .catch(() => {})
    .then(async () => {
      if (!online) throw Error();
      if (remote[k]?.data === data) return;
      const body = JSON.stringify({ kind: k, base: remote[k]?.rev || 0, data });
      const r = await fetch("/api/storage", {
        method: "POST",
        headers,
        body,
        keepalive: new Blob([body]).size < 60000,
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw Error(String(r.status));
      const row: Entry = { ...(await r.json()), data };
      if (!Number.isInteger(row.rev)) throw Error();
      remote[k] = row;
      if (k === "ipo") revisions = [row, ...revisions].slice(0, 12);
    })
    .then(
      () => {
        failed.delete(k);
      },
      (e) => {
        failed.set(
          k,
          e.message === "409"
            ? "다른 창에서 수정했습니다. 최신 기록을 다시 열어 주세요."
            : e.message === "413"
              ? "자료 크기를 줄인 뒤 다시 저장해 주세요."
              : "서버에 저장하지 못했습니다. 다시 시도해 주세요.",
        );
        throw e;
      },
    )
    .finally(() => {
      if (queues.get(k) === task) queues.delete(k);
      emit();
    });
  queues.set(k, task);
  emit();
  return task;
}
export function pendingWrites() {
  return queues.size > 0 || failed.has("ipo");
}
export async function bulk(put: Partial<Record<Kind, unknown>>) {
  if (queues.size) throw Error();
  for (const k of Object.keys(put) as Kind[]) await storeData(k, put[k]);
  location.reload();
}
