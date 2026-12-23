"use client";
import { useState, useEffect, useRef } from "react";
import {
  blank,
  demo,
  peer,
  sample,
  evaluate,
  metrics,
  units,
  peerPaste,
  hints,
  type IPO,
  type Peer,
} from "./ipo";
import { loadData, storeData, online, revisions } from "./store";
import { sheets } from "./imports";
import stocks from "./krx.json";
const companies = Object.entries(stocks) as [string, string[]][];
const byCode = new Map(companies);
const day = () => new Date(Date.now() + 32400000).toISOString().slice(0, 10);
const won = (v: number) =>
  Number.isFinite(v) ? Math.round(v).toLocaleString("ko-KR") + "원" : "—";
const pc = (v: number) =>
  Number.isFinite(v) ? (v > 0 ? "+" : "") + v.toFixed(1) + "%" : "—";
const mult = (v: number) => (Number.isFinite(v) ? v.toFixed(2) + "배" : "—");
const change = (x: number, y: number) => (y > 0 ? pc((x / y - 1) * 100) : "—");
type Case = { s: IPO; text: string };
function read() {
  try {
    if (online) return loadData("ipo") as {items: Case[]; id: number} | null;
    return JSON.parse(localStorage.getItem("larix.ipo.v1") || "null") as {
      items: Case[];
      id: number;
    } | null;
  } catch {
    return null;
  }
}
const local = () =>
  location.hostname === "127.0.0.1" && location.port === "18763";
export default function Ipo() {
  const [init] = useState(() => read());
  const [items, set] = useState<Case[]>(
    init?.items || [{ s: blank(), text: sample }],
  );
  const [id, pick] = useState(init?.id || 0);
  const { s, text } = items[id];
  const [quotes, notify] = useState(""),
    [auto, toggle] = useState(false),
    [paste, write] = useState(""),
    [pasteError, setPasteError] = useState(false),
    [progress, say] = useState(""),
    [raw, scan] = useState(""),
    [save, saved] = useState(""),
    [examples, show] = useState<ReturnType<typeof hints>>([]),
    [found, find] = useState<string[]>([]);
  const [asOf, date] = useState(day);
  const busy = useRef(false);
  const update = (delta: Partial<IPO>) =>
    set((list) =>
      list.map((x, i) => (i === id ? { ...x, s: { ...x.s, ...delta } } : x)),
    );
  const market = (text: string) =>
    set((list) => list.map((x, i) => (i === id ? { ...x, text } : x)));
  const changePeer = (i: number, p: Partial<Peer>) =>
    update({ peers: s.peers.map((x, j) => (i === j ? { ...x, ...p } : x)) });
  const [retry, retrySave] = useState(0);
  useEffect(() => {
    let current = true;
    saved("");
    if (!online) {
      // The standalone desktop edition has no public storage endpoint.
      try { localStorage.setItem("larix.ipo.v1", JSON.stringify({items,id})); }
      catch { saved("저장하지 못했습니다."); }
      return;
    }
    void storeData("ipo", {items,id}).catch(() => {
      if (current) saved("IPO 저장 실패");
    });
    return () => { current = false; };
  }, [items, id, retry]);
  function select(i: number) {
    toggle(false);
    notify("");
    write("");
    setPasteError(false);
    say("");
    scan("");
    show([]);
    find([]);
    pick(i);
  }
  function add(v: IPO) {
    set([...items, { s: v, text: sample }]);
    select(items.length);
  }
  const r = evaluate(s, text, asOf),
    m = r.market;
  const [low, mid, high] = r.targets;
  const fields = (k: keyof IPO, label: string, type = "number", ph = "") => (
    <label key={k}>
      {label}
      <input
        type={type}
        value={String(s[k])}
        step="any"
        placeholder={ph}
        onChange={(e) =>
          update({
            [k]: k === "code" ? e.target.value.toUpperCase() : e.target.value,
            ...(k === "price" || k === "code" ? { stamp: "" } : {}),
            ...(k === "code" ? { price: "", open: "" } : {}),
          })
        }
      />
    </label>
  );
  const stats = (entries: string[][]) => (
    <div className="stats">
      {entries.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
  function extract(lines: { page: string; text: string }[]) {
    const results = hints(lines);
    const relevant = lines.filter((l) =>
      /유사기업|비교기업|평가대상|적용\s*PER|주당\s*평가|PER\s*\(배\)|주가수익비율|기준주가/i.test(
        l.text,
      ),
    );
    const pages = new Set(relevant.map((l) => l.page));
    const combined = lines
      .filter((l) => pages.has(l.page))
      .map((l) => l.text)
      .join(" ")
      .replace(/\s/g, "");
    const codes = companies
      .filter(
        ([code, [name]]) =>
          code !== s.code &&
          name.length >= 3 &&
          combined.includes(name.replace(/\s/g, "")),
      )
      .slice(0, 20)
      .map(([c]) => c);
    show(results);
    find(codes);
    say(
      "금액·비율 후보 " +
        results.length +
        "개 · 관련 페이지 종목 후보 " +
        codes.length +
        "개. 원문과 대조한 항목만 선택하세요.",
    );
    scan(
      relevant
        .slice(0, 60)
        .map((l) => l.page + "  " + l.text.slice(0, 220))
        .join("\n"),
    );
  }
  async function documentFile(f: File) {
    say("자료 읽는 중…");
    show([]);
    find([]);
    scan("");
    try {
      const book = await sheets(f, say);
      extract(
        book.flatMap((sheet) =>
          sheet.rows.map((row) => ({ page: sheet.name, text: row.join(" ") })),
        ),
      );
    } catch (e) {
      say((e as Error).message);
    }
  }
  const codes = [
    ...new Set(
      [s.code, ...s.peers.filter((p) => p.use).map((p) => p.code)].filter((x) =>
        /^[A-Z0-9]{6}$/.test(x),
      ),
    ),
  ];
  async function refresh() {
    if (!local() || busy.current) return;
    if (!codes.length || codes.length > 20)
      return notify("종목코드를 1~20개 입력하세요.");
    busy.current = true;
    notify("한국투자증권 시세 조회 중…");
    try {
      const res = await fetch("http://127.0.0.1:18762/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Larix": "1" },
        body: JSON.stringify(codes),
      });
      if (!res.ok) throw Error();
      const data = (await res.json()) as Record<
        string,
        { price: string; open: string; time: string }
      >;
      const stamp = (c: string) => data[c]?.time || "";
      set((list) =>
        list.map((entry, i) => {
          if (i !== id) return entry;
          const old = entry.s;
          const stock = data[old.code];
          return {
            ...entry,
            s: {
              ...old,
              ...(stock
                ? {
                    price: stock.price,
                    open: old.date === day() ? stock.open : old.open,
                    stamp: stamp(old.code),
                  }
                : {}),
              peers: old.peers.map((p) =>
                p.use && data[p.code]
                  ? { ...p, now: data[p.code].price, stamp: stamp(p.code) }
                  : p,
              ),
            },
          };
        }),
      );
      const missing = codes.filter((c) => !data[c]);
      notify(
        "조회 성공 " +
          Object.keys(data).length +
          "건" +
          (missing.length
            ? " · 실패 " + missing.join(", ") + " 기존 값 유지"
            : ""),
      );
    } catch {
      notify(
        "시세 조회 실패 · PC에서 KIS.cmd를 실행하고 키를 확인하세요. 기존 값을 유지합니다.",
      );
    } finally {
      busy.current = false;
    }
  }
  useEffect(() => {
    if (!auto) return;
    void refresh();
    const t = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => clearInterval(t);
  }, [auto, id, codes.join(",")]);
  const enabled = mid > 0 && r.value > 0;
  const price = +s.price;
  const action = !enabled
    ? "공모가와 비교기업 2곳 이상을 입력하세요."
    : s.date && asOf < s.date
      ? "상장 전 · 비교기업 가격과 확정 공모가 확인"
      : !price
        ? "시초가와 현재가 입력 대기"
        : price <= r.stop
          ? "손실 한도 도달 · 보유 근거 재검토"
          : price >= high
            ? "상단 도달 · 잔여 물량 매도 검토"
            : price >= mid
              ? "기준 목표 도달 · 분할 매도 검토"
              : price >= low
                ? "하단 도달 · 시초가 유지 여부 확인"
                : "목표 구간 아래 · 추가 하락 위험 점검";
  const bad = s.peers.filter(
    (p) =>
      p.use &&
      p.code &&
      byCode.has(p.code) &&
      s.industry &&
      byCode.get(p.code)![2] !== s.industry,
  );
  return (
    <div className="ipo">
      <div className="line">
        <h1>IPO 공모가 · 매도 시나리오</h1>
        <div className="dealbar">
          <select
            value={id}
            aria-label="IPO 분석 목록"
            onChange={(e) => select(+e.target.value)}
          >
            {items.map(({ s }, i) => (
              <option key={i} value={i}>
                {s.name || "새 공모주 " + (i + 1)}
              </option>
            ))}
          </select>
          <button onClick={() => add(demo())}>가상 예시</button>
          <button className="primary" onClick={() => add(blank())}>
            ＋ 새 IPO
          </button>
          <button
            onClick={() => {
              if (confirm("현재 IPO 분석을 삭제할까요?")) {
                set(
                  items.length > 1
                    ? items.filter((_, i) => id !== i)
                    : [{ s: blank(), text: sample }],
                );
                select(0);
              }
            }}
          >
            삭제
          </button>
        </div>
      </div>
      <small>
        {save ? <button onClick={() => retrySave(n => n + 1)}>IPO 다시 저장</button> : "종목별로 입력값과 표본을 저장합니다. 원문 제외"}
      </small>
      {online && (
        <details>
          <summary>IPO 이전 기록 · 최근 12건</summary>
          {revisions.map((row) => {
            const rec = JSON.parse(row.data) as { items: Case[]; id: number };
            return (
              <div key={row.rev} className="dealbar">
                <span>
                  {new Date(row.at).toLocaleString("ko-KR")} ·{" "}
                  {rec.items[rec.id].s.name || "미입력"}
                </span>
                <button
                  onClick={() => {
                    set([...items, rec.items[rec.id]]);
                    select(items.length);
                  }}
                >
                  사본 열기
                </button>
              </div>
            );
          })}
        </details>
      )}
      <section className="ipoHero">
        <div className="line">
          <strong>
            {s.name || "분석할 기업"} · {r.status}
          </strong>
          <small>{s.stamp ? "KIS 조회 " + s.stamp : "수동 입력 기준"}</small>
        </div>
        {stats([
          ["확정 공모가", won(r.offer)],
          ["비교기업 재평가", won(r.value)],
          ["첫날 기준 목표", enabled ? won(mid) : "—"],
          ["공모가 대비", enabled ? change(mid, r.offer) : "—"],
        ])}
        <strong>{action}</strong>
        <p>
          목표가는 입력 조건에 따른 추정치입니다. 수수료·세금 제외
        </p>
      </section>
      <section>
        <h2>01　투자설명서 · 공모가 검산</h2>
        <details className="inset">
          <summary>PDF·엑셀 또는 복사한 문장에서 수치 후보 찾기</summary>
          <input
            type="file"
            accept=".pdf,.xlsx"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void documentFile(f);
              e.target.value = "";
            }}
          />
          <textarea
            value={raw}
            onChange={(e) => scan(e.target.value)}
            placeholder="확정 공모가액 15,000원 · 적용 PER 20배 · 주당순이익 1,000원"
            rows={4}
          />
          <button
            onClick={() =>
              extract(
                raw.split("\n").map((text) => ({ page: "붙여넣기", text })),
              )
            }
          >
            문장 분석
          </button>
          <p>{progress}</p>
          {examples.map((x) => (
            <div key={x.field + x.v} className="dealbar">
              <button
                onClick={() =>
                  update({
                    [x.field]: x.v,
                    ...(x.field === "multiple" || x.field === "base"
                      ? { metric: 0 }
                      : {}),
                  })
                }
              >
                {x.page} · {x.label} {x.v} 적용
              </button>
              <small>{x.text.slice(0, 160)}</small>
            </div>
          ))}
          <div className="dealbar">
            {found.map((code) => (
              <button
                key={code}
                onClick={() =>
                  update({
                    peers: [
                      ...s.peers.filter((p) => p.name || p.code || p.multiple),
                      { ...peer(), code, name: byCode.get(code)![0] },
                    ],
                  })
                }
              >
                ＋ {byCode.get(code)![0]}
              </button>
            ))}
          </div>
        </details>
        <div className="ipoFields">
          {fields("name", "회사명", "text")}
          {fields("code", "상장 종목코드", "text", "6자리")}
          {fields("date", "상장일", "date")}
          {fields("ref", "주관사 주가 기준일", "date")}
          {fields("offer", "확정 공모가 · 원")}
          <label>
            평가 방식
            <select
              value={s.metric}
              onChange={(e) => {
                if (confirm("배수와 주당 지표를 초기화하고 방식을 변경할까요?"))
                  update({
                    metric: +e.target.value,
                    base: "",
                    multiple: "",
                    peers: s.peers.map((p) => ({ ...p, multiple: "" })),
                  });
              }}
            >
              {metrics.map((x, i) => (
                <option key={x} value={i}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          {fields("base", units[s.metric] + " · 원")}
          {fields("multiple", "주관사 적용 배수")}
          {fields("discount", "설명서 할인율 · %")}
          {fields("years", "추정 실적까지 연수")}
          {fields("rate", "연간 현가 할인율 · %")}
          {s.metric === 3 && fields("debt", "주당 순차입금 · 원")}
          {fields("float", "상장일 유통 가능 · %")}
          {fields("lock", "첫 의무보유 해제일", "date")}
          {fields("industry", "주력 업종", "text", "비교기업 업종 클릭")}
        </div>
        {stats([
          ["현가 환산 주당 지표", won(r.pv)],
          ["주관사 배수 평가액", won(r.filed)],
          ["할인 적용 산출가", won(r.implied)],
          [
            "실제 할인율",
            r.filed > 0 ? pc((1 - r.offer / r.filed) * 100) : "—",
          ],
        ])}
        <small>
          이미 현가로 환산된 지표는 연수를 0으로 두세요. EV/EBITDA는 주당
          순차입금을 차감합니다. 순현금은 음수로 입력합니다.
        </small>
        {Math.abs(r.implied / r.offer - 1) > 0.01 && (
          <p className="error">
            산출가와 확정가가 1% 넘게 다릅니다. 수요예측 후 확정가 변경,
            할인율과 주식 수를 확인하세요.
          </p>
        )}
      </section>
      <section>
        <h2>02　비교기업 선정과 주가 변동</h2>
        <p>
          설명서의 기준주가와 당시 배수를 입력하세요. 현재가는 같은 주식 수·실적
          기준으로 환산합니다. 액면분할이나 증자가 있었다면 기준가부터
          조정하세요.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "포함",
                  "종목명 / 업종",
                  "종목코드",
                  "기준주가",
                  "당시 배수",
                  "현재가",
                  ...(s.metric === 3 ? ["주당 순차입금"] : []),
                  "변동률",
                  "재산정",
                  "검토",
                  "",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.peers.map((p, i) => {
                const industry = byCode.get(p.code)?.[2];
                const input = (k: "base" | "now" | "multiple" | "debt") => (
                  <input
                    aria-label={i + 1 + " " + k}
                    type="number"
                    step="any"
                    value={p[k]}
                    onChange={(e) =>
                      changePeer(i, {
                        [k]: e.target.value,
                        ...(k === "now" ? { stamp: "" } : {}),
                      })
                    }
                  />
                );
                return (
                  <tr key={i}>
                    <td>
                      <input
                        type="checkbox"
                        checked={p.use}
                        aria-label={"포함 " + (i + 1)}
                        onChange={(e) =>
                          changePeer(i, { use: e.target.checked })
                        }
                      />
                    </td>
                    <td>
                      <input
                        placeholder="회사명"
                        value={p.name}
                        onChange={(e) => {
                          const name = e.target.value;
                          const code =
                            companies.find(([, a]) => a[0] === name)?.[0] || "";
                          changePeer(i, { name, code, stamp: "", now: "" });
                        }}
                      />
                      {industry && (
                        <button
                          className="link"
                          onClick={() => update({ industry })}
                        >
                          {industry}
                        </button>
                      )}
                    </td>
                    <td>
                      <input
                        placeholder="005930"
                        value={p.code}
                        maxLength={6}
                        onChange={(e) => {
                          const code = e.target.value.toUpperCase();
                          changePeer(i, {
                            code,
                            name: byCode.get(code)?.[0] || p.name,
                            stamp: "",
                            now: "",
                          });
                        }}
                      />
                    </td>
                    <td>{input("base")}</td>
                    <td>{input("multiple")}</td>
                    <td>
                      {input("now")}
                      <small>{p.stamp || "수동"}</small>
                    </td>
                    {s.metric === 3 && <td>{input("debt")}</td>}
                    <td>
                      {change(+p.now, +p.base) === "-100.0%"
                        ? "—"
                        : change(+p.now, +p.base)}
                    </td>
                    <td>{p.updated > 0 ? mult(p.updated) : "—"}</td>
                    <td>
                      {p.reason ||
                        (!(p.updated > 0)
                          ? "가격 확인"
                          : Math.abs(p.updated / r.central - 1) > 0.5
                            ? "중앙값 ±50% 밖"
                            : industry && s.industry && industry !== s.industry
                              ? "업종 확인"
                              : "반영")}
                    </td>
                    <td>
                      <button
                        onClick={() =>
                          update({ peers: s.peers.filter((_, j) => j !== i) })
                        }
                      >
                        삭제
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="dealbar">
          <button onClick={() => update({ peers: [...s.peers, peer()] })}>
            ＋ 비교기업
          </button>
          {local() ? (
            <>
              <button className="primary" onClick={() => void refresh()}>
                KIS 현재가 조회
              </button>
              <button onClick={() => toggle(!auto)}>
                {auto ? "자동 갱신 중지" : "30초 자동 갱신"}
              </button>
            </>
          ) : (
            <small>비교기업의 현재가를 입력하세요.</small>
          )}
          {fields("haircut", "보수 조정률 · %")}
        </div>
        <small>
          {quotes}{" "}
          {auto ? "표시 중인 화면만 갱신 · 시각은 조회 시점입니다." : ""}
        </small>
        <details>
          <summary>엑셀에서 여러 기업 붙여넣기</summary>
          <textarea
            rows={3}
            placeholder="종목명  종목코드(없으면 -)  기준주가  현재가  당시배수  주당순차입금(선택)"
            value={paste}
            onChange={(e) => { write(e.target.value); setPasteError(false); }}
          />
          <button
            onClick={() => {
              const a = peerPaste(paste);
              if (a.length && a.length === paste.trim().split(/\n/).length)
                update({ peers: a });
              else setPasteError(true);
            }}
          >
            비교표 교체
          </button>
          {pasteError && <small role="status">열 순서와 숫자를 확인해 주세요. 종목코드가 없으면 -를 입력하세요.</small>}
        </details>
        {stats([
          ["포함 기업 당시 평균", mult(r.original)],
          ["동일 표본 당시 중앙값", mult(r.old)],
          ["현재 중앙값", mult(r.central)],
          ["배수 변화", change(r.central, r.old)],
        ])}
        {r.original > 0 && +s.multiple > 0 && (
          <p>
            주관사 배수는 포함 기업의 당시 단순평균 대비{" "}
            {change(+s.multiple, r.original)}입니다.{" "}
            {Math.abs(+s.multiple / r.original - 1) > 0.05
              ? "가중치·비경상 이익·비교 기간을 확인하세요."
              : ""}
          </p>
        )}
        <small>
          현재 배수 = 당시 배수 × 현재가 ÷ 기준주가. EV 방식은 두 가격에 주당
          순차입금을 더합니다. 비교 가치에는 현재 중앙값을 사용합니다.
        </small>
        {!r.enough && (
          <p className="error">
            유효 기업이 2곳 이상이어야 합니다. 포함한 기업의 누락된 현재가와
            기준주가도 확인하세요.
          </p>
        )}
        {r.valid.length === 2 && (
          <p>비교기업이 2곳뿐이라 범위가 불안정합니다.</p>
        )}
        {bad.length > 0 && (
          <p className="error">
            주력 업종과 분류가 다른 기업 {bad.map((p) => p.name).join(", ")} ·
            매출 구성과 수익성이 유사한지 검토하세요.
          </p>
        )}
      </section>
      <section>
        <h2>03　최근 IPO 수급 · 프리미엄</h2>
        <p>
          분석일 기준 60일 이내, 대상 상장일 이전의 최대 20곳을 사용합니다. 5곳
          미만이면 수급 가중치는 0%입니다.
        </p>
        <div className="dealbar">
          <label>
            분석일
            <input
              type="date"
              value={asOf}
              onChange={(e) => date(e.target.value)}
            />
          </label>
          <label>
            수급 반영 {s.weight}%
            <input
              type="range"
              min={0}
              max={100}
              value={s.weight}
              onChange={(e) => update({ weight: e.target.value })}
            />
          </label>
          <small>
            유효 표본 {m.all.length}곳 · 최신 {m.all[0]?.date || "없음"}
          </small>
        </div>
        {stats([
          ["시초가 중앙값", pc(m.open)],
          ["종가 중앙값", pc(m.close)],
          ["종가 공모가 상회", pc(m.win)],
          ["종가 시초가 하회", pc(m.fade)],
        ])}
        <details>
          <summary>표본 확인·수정 · 기본 자료 2026.12.22 마감</summary>
          <p>
            상장일(YYYY-MM-DD) / 종목명 / 시초가 수익률 / 첫날 종가 수익률 /
            5거래일 종가 수익률(선택). 공모가 대비 %로 공백이나 탭으로
            구분하세요.
          </p>
          <textarea
            rows={9}
            value={text}
            onChange={(e) => market(e.target.value)}
          />
          <div className="dealbar">
            <button onClick={() => market(sample)}>기본 자료 복원</button>
            <a
              href="https://blog.hantedclass.com/ipo/results/"
              target="_blank"
              rel="noreferrer"
            >
              하월 신규상장 통계
            </a>
            <a
              href="https://kind.krx.co.kr/listinvstg/pubprcCmpStkprcByIssue.do?method=pubprcCmpStkprcByIssueMain"
              target="_blank"
              rel="noreferrer"
            >
              KRX 공모가 대비 등락률
            </a>
          </div>
        </details>
      </section>
      <section>
        <h2>04　매도 가격과 시점별 점검</h2>
        <div className="ipoBands">
          {r.scenarios.map((x, i) => (
            <div key={i}>
              <small>
                {["하단 · 25백분위", "기준 · 중앙값", "상단 · 75백분위"][i]}
              </small>
              <strong>{enabled ? won(x.target) : "—"}</strong>
              <span>{enabled ? change(x.target, r.offer) : "—"}</span>
              <small>
                비교 가치 {won(x.intrinsic)} · 시장 {pc(x.premium)}
              </small>
            </div>
          ))}
        </div>
        <p>
          첫날 목표 = 비교 가치 × {100 - Math.round(r.w * 100)}% + 공모가 × (1 +
          첫날 종가 수익률) × {Math.round(r.w * 100)}%. 초기 35%는 조정 가능한
          가정입니다. 신규 공모 보통주 첫날 가격 범위 60~400%를 적용하며 호가
          단위 반올림 전입니다.
        </p>
        <div className="ipoFields">
          {fields("open", "상장일 시초가 · 원")}
          {fields("price", "현재가 · 원")}
          {fields("stop", "공모가 대비 손실 한도 · %")}
        </div>
        <div className="ipoPlan">
          <p>
            <b>장 시작</b>　
            {enabled && +s.open > 0
              ? +s.open >= mid
                ? "시초가가 기준 목표 이상입니다. 초반 분할 매도를 검토하세요."
                : "시초가는 기준 목표 아래입니다. 현재가가 시초가를 유지하는지 확인하세요."
              : "시초가 확인 후 목표 범위와 비교합니다."}
          </p>
          <p>
            <b>장중</b>　{action}{" "}
            {price > 0 && +s.open > 0
              ? "· 시초가 대비 " + change(price, +s.open)
              : ""}{" "}
            · 손실 기준 {won(r.stop)}
          </p>
          <p>
            <b>마감 전</b>　
            {m.all.length >= 5
              ? "표본 중 " +
                m.all.filter((x) => x.c < x.o).length +
                "곳이 시초가보다 낮게 마감했습니다."
              : "비교할 표본이 부족합니다."}{" "}
            {m.paired >= 5
              ? "5거래일 종가의 첫날 종가 대비 수익률 중앙값 " + pc(m.hold)
              : "5거래일 표본이 5건 미만이라 보유 우위 판단은 보류합니다."}
          </p>
          <p>
            <b>상장 후</b>　
            {+s.float > 0 ? "상장일 유통 가능 " + s.float + "% · " : ""}
            {s.lock
              ? "의무보유 해제 " + s.lock + " · 추가 유통 물량 확인"
              : "의무보유 해제 일정과 실제 출회량을 확인하세요."}
          </p>
        </div>
        <label>
          심사 메모
          <textarea
            rows={3}
            value={s.notes}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </label>
        <button onClick={() => window.print()}>분석 인쇄 · PDF 저장</button>
      </section>
    </div>
  );
}
