import { useEffect, useState } from "react";
import { status, boot, online, operator, flush, bulk, loadData } from "./store";
import { valid } from "./model";
function dump() {
  const obj = Object.fromEntries(
    (["work", "favorites", "models", "ipo"] as const).map((k) => [
      k,
      loadData(k),
    ]),
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(obj)], { type: "application/json" }),
  );
  a.download = "Larix-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function merge(file: File, feedback: (text: string) => void) {
  try {
    if (file.size > 9000000) throw Error();
    const input = JSON.parse(await file.text());
    const put: Record<string, any> = {};
    if (input.models?.length) {
      if (!input.models.every((x: any) => valid(x.data))) throw Error();
      const m = loadData("models") || [];
      put.models = [
        ...input.models.filter((x: any) => !m.some((y: any) => y.id === x.id)),
        ...m,
      ];
    }
    if (input.favorites?.length) {
      const f = loadData("favorites") || [];
      put.favorites = [
        ...f,
        ...input.favorites.filter(
          (x: any) =>
            typeof x.name === "string" &&
            Array.isArray(x.news) &&
            !f.some((y: any) => y.code === x.code),
        ),
      ];
    }
    if (input.ipo?.items?.length) {
      if (
        !input.ipo.items.every(
          (x: any) =>
            typeof x.s?.name === "string" &&
            Array.isArray(x.s.peers) &&
            typeof x.text === "string",
        )
      )
        throw Error();
      put.ipo = {
        id: input.ipo.id,
        items: [...input.ipo.items, ...(loadData("ipo")?.items || [])],
      };
    }
    if (input.work?.length) {
      const old = loadData("work") || [];
      if (
        !input.work.every(
          (r: any) =>
            typeof r.state?.data?.name === "string" &&
            Array.isArray(r.state.data.history) &&
            Array.isArray(r.state.data.params),
        )
      )
        throw Error();
      put.work = [...input.work, ...old]
        .sort((a, b) => b.updated - a.updated)
        .slice(0, 30)
        .map((x, i, a) => ({
          ...x,
          seq: a.length - i,
          state: { ...x.state, id: null, version: null },
        }));
    }
    if (!Object.keys(put).length) throw Error();
    if (
      !confirm(
        "기록을 합칠까요? 중복 모델은 기존 내용을 유지하고 작업 이력은 최근 30건만 남깁니다.",
      )
    )
      return;
    await bulk(put);
  } catch {
    feedback("기록을 불러오지 못했습니다. Larix에서 내보낸 JSON 파일을 선택해 주세요.");
  }
}
export function StorageBar() {
  const [message, display] = useState(status);
  const [hint, feedback] = useState("");
  const [importing, start] = useState(false);
  useEffect(() => {
    const cb = () => display(status);
    window.addEventListener("lf-sync", cb);
    return () => window.removeEventListener("lf-sync", cb);
  }, []);
  return (
    <div className="resumeBar">
      <span role="status">{message}</span>
      {!online ? (
        <button
          onClick={async () => {
            if (
              confirm(
                "이 브라우저의 분석 기록과 관심기업을 서버에 저장할까요? 기존 서버 기록이 우선 적용됩니다.",
              )
            ) {
              await boot(true);
              if (
                online &&
                !status.includes("실패") &&
                !status.includes("초과")
              )
                location.reload();
            }
          }}
        >
          서버 DB 연결
        </button>
      ) : /실패|초과/.test(message) ? (
        <button onClick={() => void flush()}>다시 저장</button>
      ) : null}
      <button onClick={dump}>기록 내보내기</button>
      {operator && (
        <label>
          이전 기록 가져오기
          <input
            disabled={importing}
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) {
                start(true);
                feedback("");
                await merge(f, feedback);
                start(false);
              }
            }}
          />
        </label>
      )}
      {hint && <small role="status">{hint}</small>}
    </div>
  );
}
