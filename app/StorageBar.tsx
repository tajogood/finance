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
async function merge(file: File) {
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
        "본인이 내보낸 기록만 가져오세요. 같은 ID의 모델은 기존 값을 유지하며 작업 이력은 최근 30건을 남깁니다. 계속할까요?",
      )
    )
      return;
    await bulk(put);
  } catch {
    alert("파일을 확인하세요. Larix 백업 JSON만 지원됩니다.");
  }
}
export function StorageBar() {
  const [message, display] = useState(status);
  const [importing, start] = useState(false);
  useEffect(() => {
    const cb = () => display(status);
    window.addEventListener("lf-sync", cb);
    return () => window.removeEventListener("lf-sync", cb);
  }, []);
  return (
    <div className="resumeBar">
      <b>
        {operator ? "운영자 공간" : "공개 체험판"} · {message}
      </b>
      {!online ? (
        <button
          onClick={async () => {
            if (
              confirm(
                "이 브라우저의 모델, 작업 이력, 관심기업, IPO 입력을 서버에 저장합니다. HTTP에서는 기밀 자료를 입력하지 마세요. 이미 DB에 기록이 있으면 서버 기록을 우선합니다. 계속할까요?",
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
      ) : (
        <button onClick={() => void flush()}>저장 재시도</button>
      )}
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
                await merge(f);
                start(false);
              }
            }}
          />
        </label>
      )}
      {!operator && (
        <small>
          HTTP · 기밀 자료 입력 금지. DB 기록은 브라우저 쿠키로 구분되며 쿠키
          삭제 시 접근할 수 없습니다.
        </small>
      )}
    </div>
  );
}
