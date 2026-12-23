import {fetch as localFetch} from "./guest"
import { useEffect, useRef, useState } from "react";
import type { Model } from "./model";
export type SnapshotState = {
  data: Model;
  tab: number;
  pro: boolean;
  id: string | null;
  version: number | null;
};
export type Revision = { seq: number; updated: number; state: SnapshotState };
const route = "/api/workspace";
export async function recent() {
  const r = await localFetch(route, { cache: "no-store" });
  if (!r.ok) throw Error();
  return (await r.json()) as Revision[];
}
export function useResume(state: SnapshotState, enabled: boolean) {
  const [rows, list] = useState<Revision[]>([]);
  const [error, fail] = useState("");
  const [retry, again] = useState(0);
  const [on, start] = useState(false);
  const [saved, mark] = useState("");
  const [sending, send] = useState(false);
  const lock = useRef(false);
  const json = JSON.stringify(state);
  function init(history: Revision[], baseline: SnapshotState) {
    list(history);
    mark(JSON.stringify(baseline));
    fail("");
    start(true);
  }
  const pending = enabled && on && saved !== json;
  useEffect(() => {
    if (!pending || error || sending) return;
    async function write() {
      if (lock.current) return;
      lock.current = true;
      send(true);
      try {
        const body = JSON.stringify({
          base: rows[0]?.seq ?? 0,
          state: JSON.parse(json),
        });
        const r = await localFetch(route, {
          method: "POST",
          headers: { "X-Larix": "1", "Content-Type": "application/json" },
          body,
          keepalive: new Blob([body]).size < 60000,
          signal: AbortSignal.timeout(15000),
        });
        if (r.status === 409)
          return fail(
            "다른 창에 더 최근 작업이 있습니다. 현재 내용을 사본으로 저장한 뒤 새로고침하세요.",
          );
        if (!r.ok)
          return fail(
            r.status === 413
              ? "자동 저장 용량을 초과했습니다."
              : "자동 저장 실패 · 입력값과 연결을 확인하세요.",
          );
        const rec = {
          ...((await r.json()) as Pick<Revision, "seq" | "updated">),
          state: JSON.parse(json),
        };
        list((old) => [rec, ...old].slice(0, 30));
        mark(json);
      } catch {
        fail("자동 저장 실패 · 연결을 확인하세요.");
      } finally {
        lock.current = false;
        send(false);
      }
    }
    const timer = setTimeout(write, 850);
    const flush = () => {
      if (document.visibilityState === "hidden") void write();
    };
    document.addEventListener("visibilitychange", flush);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [pending, error, sending, json, rows, retry]);
  return {
    init,
    rows,
    error,
    pending,
    sending,
    on,
    retry: () => {
      fail("");
      again((n) => n + 1);
    },
  };
}
