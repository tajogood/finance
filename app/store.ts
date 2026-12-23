const keys = {
  ipo: "larix.ipo.v1",
  models: "lf-public-models",
  work: "lf-public-work",
  favorites: "lf-public-favorites",
};
type Kind = keyof typeof keys;
type Entry = { rev: number; at: number; data: string };
const kinds = Object.keys(keys) as Kind[];
let remote: Partial<Record<Kind, Entry>> = {},
  pending = new Set<Kind>(),
  running = false;
export let revisions: Entry[] = [];
let importing = false;
export let online = false,
  operator = false;
export let status = "브라우저 저장";
const headers = { "X-Larix": "1", "Content-Type": "application/json" };
function emit(s: string) {
  status = s;
  window.dispatchEvent(new Event("lf-sync"));
}
const local = (k: Kind) => localStorage.getItem(keys[k]);
export function loadData(k: Kind) {
  return JSON.parse(local(k) || "null");
}
export function storeData(k: Kind, value: unknown) {
  const data = JSON.stringify(value);
  localStorage.setItem(keys[k], data);
  if (!online || (remote[k]?.data === data && !running)) return;
  pending.add(k);
  emit("서버 DB 저장 중…");
  if (!importing) void flush();
}
export async function bulk(put: Partial<Record<Kind, unknown>>) {
  if (running || pending.size) throw Error();
  importing = true;
  try {
    for (const k of Object.keys(put) as Kind[]) storeData(k, put[k]);
  } finally {
    importing = false;
  }
  await flush();
  if (!pending.size) location.reload();
}
export async function flush() {
  if (!online || running || !pending.size) return;
  running = true;
  try {
    while (pending.size) {
      const k = pending.values().next().value!;
      const data = local(k)!;
      const body = JSON.stringify({ kind: k, base: remote[k]?.rev || 0, data });
      const r = await fetch("/api/storage", {
        method: "POST",
        headers,
        body,
        keepalive: new Blob([body]).size < 60000,
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) {
        emit(
          r.status === 409
            ? "저장 충돌 · 기존 창을 확인하세요. 이 브라우저에만 변경이 남아 있습니다."
            : r.status === 413
              ? "DB 용량 초과 · 브라우저에만 저장됨"
              : "DB 저장 실패 · 브라우저에만 저장됨",
        );
        return;
      }
      const row = { ...((await r.json()) as Entry), data };
      remote[k] = row;
      if (k === "ipo") revisions = [row, ...revisions].slice(0, 12);
      if (local(k) === data) pending.delete(k);
    }
    emit("서버 DB 저장 완료 · " + new Date().toLocaleTimeString("ko-KR"));
  } catch {
    emit("DB 연결 실패 · 브라우저에만 저장됨");
  } finally {
    running = false;
  }
}
export async function boot(force = false) {
  if (location.hostname === "127.0.0.1" && location.port === "18762") return;
  try {
    const auto = location.hostname === "127.0.0.1" && location.port === "18763";
    if (!force && !auto && localStorage.getItem("lf-db") !== "on") return;
    const r = await fetch("/api/storage", {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      emit("서버 DB 미연결 · 설치 상태 확인 필요");
      return;
    }
    const result = (await r.json()) as {
      operator: boolean;
      entries: typeof remote;
      history: Entry[];
    };
    remote = result.entries;
    operator = result.operator;
    revisions = result.history;
    for (const k of kinds) {
      const row = remote[k],
        prior = local(k);
      if (row) {
        if (prior && prior !== row.data)
          localStorage.setItem("lf-backup-" + k, prior);
        localStorage.setItem(keys[k], row.data);
      } else if (prior) pending.add(k);
    }
    online = true;
    localStorage.setItem("lf-db", "on");
    emit(operator ? "운영자 DB 연결됨" : "서버 DB 연결됨");
    await flush();
  } catch {
    emit("DB 연결 실패 · 브라우저 저장");
  }
}
