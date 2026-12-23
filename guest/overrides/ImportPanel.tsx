import { fetch as localFetch } from "./guest";
("use client");
import Batch from "./Batch";
import { blankQuality } from "./quality";
import { accountFacts, valueAt, keys } from "./evidence";
import { SourceTable } from "./Research";
import { useState, useRef } from "react";
import { Upload, Search } from "lucide-react";
import { type Model } from "./model";
import { clipboard, type Sheet, sheets, detect, names, unzip } from "./imports";
export async function connect(body: object) {
  const r = await localFetch("/api/connect", {
    method: "POST",
    headers: { "X-Larix": "1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      ((await r.json()) as any).error || "로그인 또는 연결 상태를 확인하세요.",
    );
  return r;
}
export default function ImportPanel({
  d,
  patch,
}: {
  d: Model;
  patch: (x: Partial<Model>) => void;
}) {
  const [batch, sendBatch] = useState<File[]>([]);
  const [view, set] = useState(""),
    [list, load] = useState<Sheet[]>([]),
    [idx, choose] = useState(0),
    [scale, unit] = useState(1),
    [rev, flip] = useState(false),
    [source, origin] = useState(""),
    [message, note] = useState(""),
    [busy, spin] = useState(false),
    [q, find] = useState(d.evidence?.company || ""),
    [matches, results] = useState<string[][]>([]),
    [basis, change] = useState(d.evidence?.basis === "별도" ? "OFS" : "CFS"),
    [code, select] = useState(d.evidence?.code || ""),
    [company, title] = useState(d.evidence?.company || "");
  const [column, assign] = useState(-1);
  function letter(n: number): string {
    return (
      (n >= 26 ? letter(Math.floor(n / 26) - 1) : "") +
      String.fromCharCode(65 + (n % 26))
    );
  }
  const [raw, write] = useState("");
  const [excluded, skip] = useState<string[]>([]);
  const chosen = list[idx],
    ev = chosen?.evidence,
    parsed = ev
      ? [0, 1, 2, 3].map((k) => [0, 1, 2].map((j) => valueAt(ev, k, j)))
      : detect(
          chosen?.rows || [],
          rev,
          scale,
          /xlsx$/i.test(source) || view === "표 붙여넣기" ? d.year : undefined,
          column,
        );
  const old = [...d.history, ["", "", d.cash], ["", "", d.fixed]];
  const values = parsed.map((r, i) =>
    r.map((x, j) => (!ev && excluded.includes(i + "-" + j) ? "" : x)),
  );
  const count = values.reduce(
    (n, r, i) => n + r.filter((v, j) => v && (i < 2 || j === 2)).length,
    0,
  );
  const prev = d.evidence;
  const same = !!(
    ev &&
    prev &&
    prev.year === ev.year &&
    prev.basis === ev.basis &&
    (prev.code && ev.code
      ? prev.code === ev.code
      : prev.company &&
        prev.company.replace(/주식회사|\s/g, "") ===
          ev.company.replace(/주식회사|\s/g, ""))
  );
  const checks = same
    ? keys.flatMap((name, i) =>
        [0, 1, 2].flatMap((j) => {
          const a = valueAt(prev, i, j),
            b = valueAt(ev, i, j);
          if (!a || !b) return [];
          return [
            {
              name,
              year: d.year - 2 + j,
              a,
              b,
              diff: Math.abs(+a - +b) > 0.000000005,
            },
          ];
        }),
      )
    : [];
  const [preserve, keep] = useState(true);
  async function run(fn: () => Promise<void>) {
    spin(true);
    note("");
    load([]);
    try {
      await fn();
    } catch (e) {
      note((e as Error).message);
    } finally {
      note((prev) => (prev.endsWith("쪽 분석 중") ? "" : prev));
      spin(false);
    }
  }
  function prepare(data: Sheet[], name: string) {
    const i = data.findIndex((s) => detect(s.rows, false, 1)[0][2]);
    if (!data.length) throw Error("가져올 수 있는 내용이 없습니다.");
    skip([]);
    assign(-1);
    load(data);
    choose(data[0].evidence ? 0 : Math.max(i, 0));
    origin(name);
  }
  const index = useRef<string>("");
  async function search() {
    results([]);
    select("");
    title("");
    if (q.trim().length < 2) throw Error("검색어 두 글자 이상을 입력하세요.");
    if (!index.current) {
      const r = await localFetch("/api/market", {
        method: "POST",
        headers: { "X-Larix": "1", "Content-Type": "application/json" },
        body: JSON.stringify({ action: "directory" }),
      });
      if (r.ok) index.current = await r.text();
      else {
        const bytes = new Uint8Array(
          await (await connect({ kind: "index" })).arrayBuffer(),
        );
        const src = new TextDecoder().decode(
          Object.values(unzip(bytes, true))[0],
        );
        index.current = Array.from(
          src.matchAll(
            /<corp_code>([0-9]+)<\/corp_code>\s*<corp_name>([^<]*)<\/corp_name>/g,
          ),
          (x) => x[1] + "||" + x[2],
        ).join("\n");
      }
    }
    const found: string[][] = [];
    const query = q.trim().toLowerCase();
    for (const row of index.current.split("\n")) {
      const [code, stock, name] = row.split("|");
      if (!name) continue;
      if (
        query === stock.toLowerCase() ||
        query === code ||
        query === name.toLowerCase()
      )
        found.unshift([code, name]);
      else if (found.length < 50 && name.toLowerCase().includes(query))
        found.push([code, name]);
    }
    results(found.slice(0, 50));
    if (found.length) {
      select(found[0][0]);
      title(found[0][1]);
    }
    if (!found.length) note("일치하는 기업이 없습니다.");
  }
  async function accounts(id = code, name = company, kind = basis) {
    const data = (await (
      await connect({ kind: "accounts", code: id, year: d.year, basis: kind })
    ).json()) as Sheet;
    const rows = data.rows.map((r) =>
      r.map((v, i) => (i && v === "" ? "미기재" : v)),
    );
    prepare(
      [
        {
          name: d.year + "년 " + (kind === "CFS" ? "연결" : "별도"),
          rows,
          evidence: {
            ...accountFacts(
              data.rows,
              name,
              d.year,
              kind === "CFS" ? "연결" : "별도",
            ),
            code: id,
          },
        },
      ],
      "DART " + id,
    );
    unit(1e-8);
    flip(false);
  }
  return (
    <>
      <div className="line">
        <h2>재무자료 불러오기</h2>
        <small>기준연도 {d.year}년</small>
      </div>
      <div className="row imports">
        {["파일 가져오기", "DART 검색", "표 붙여넣기"].map((x, i) => (
          <button
            className={view === x ? "primary" : ""}
            key={x}
            onClick={() => {
              set(view === x ? "" : x);
              load([]);
              note("");
            }}
          >
            {i === 1 ? <Search /> : <Upload />}
            {i === 2 ? x : i ? "DART 기업 검색" : "사업보고서 PDF · 엑셀"}
          </button>
        ))}
        {d.evidence?.code && (
          <button
            disabled={busy}
            onClick={() => {
              set("DART 검색");
              select(d.evidence!.code!);
              title(d.evidence!.company);
              change(d.evidence!.basis === "별도" ? "OFS" : "CFS");
              run(() =>
                accounts(
                  d.evidence!.code!,
                  d.evidence!.company,
                  d.evidence!.basis === "별도" ? "OFS" : "CFS",
                ),
              );
            }}
          >
            같은 연도 공시 재조회
          </button>
        )}
        {d.source && <small>{d.source}</small>}
      </div>
      <Batch files={batch} d={d} patch={patch} close={() => sendBatch([])} />
      {!view && !d.source && (
        <p>
          연간 DART 사업보고서의 연결·별도 실적과 원문 페이지를 확인할 수
          있습니다. 직접 입력은 아래에서 시작하세요.
        </p>
      )}
      {view && (
        <fieldset className="inset" disabled={busy}>
          {view === "표 붙여넣기" ? (
            <>
              <p>
                계정명과 연도 행을 함께 복사하세요. 연도가 없으면 기준연도에
                맞춰 정렬합니다. 단위가 없으면 억원으로 읽습니다.
              </p>
              <textarea
                style={{ width: "100%", minHeight: 115 }}
                aria-label="재무 표"
                maxLength={60000}
                value={raw}
                placeholder={
                  "항목 2023 2024 2025\n매출액 80 90 105\n영업이익 (3) 5 12"
                }
                onChange={(e) => {
                  write(e.target.value);
                  load([]);
                  note("");
                }}
              />
              <div className="dealbar">
                <button
                  onClick={() => {
                    write(
                      "단위: 백만원\n항목 2025 2024 2023 2026E\n매출액 10,500 9,000 8,000 12,000\n영업이익 1,200 500 (300) 1,500",
                    );
                    load([]);
                    note("");
                  }}
                >
                  예시 표 보기
                </button>
                <button
                  className="primary"
                  disabled={!raw.trim()}
                  onClick={() =>
                    run(async () => {
                      const { rows, scale } = clipboard(raw);
                      prepare([{ name: "재무 실적", rows }], "붙여넣기");
                      unit(scale);
                      flip(false);
                    })
                  }
                >
                  미리보기
                </button>
              </div>
            </>
          ) : view === "파일 가져오기" ? (
            <>
              <p>
                XLSX 또는 텍스트 PDF · 최대 20MB, PDF 첫 600쪽. 브라우저 안에서
                읽습니다.
              </p>
              <input
                type="file"
                multiple
                accept=".xlsx,.pdf"
                onChange={(e) => {
                  const inputs = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (inputs.length > 1) {
                    load([]);
                    set("");
                    sendBatch(inputs);
                    return;
                  }
                  const f = inputs[0];
                  if (f)
                    run(async () => {
                      prepare(await sheets(f, note), f.name);
                      unit(1);
                      flip(false);
                    });
                }}
              />
            </>
          ) : (
            <>
              <p>2023~2025년 수록된 사업보고서 데이터를 조회합니다.</p>
              <div className="row">
                <input
                  placeholder="기업명 검색"
                  value={q}
                  onChange={(e) => {
                    find(e.target.value);
                    select("");
                    title("");
                    results([]);
                    load([]);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing)
                      run(search);
                  }}
                />
                <button onClick={() => run(search)}>기업 검색</button>
              </div>
              {matches.length > 0 && (
                <select
                  value={code}
                  onChange={(e) => {
                    select(e.target.value);
                    title(
                      matches.find((x) => x[0] === e.target.value)?.[1] || "",
                    );
                    load([]);
                  }}
                >
                  <option value="">기업 선택</option>
                  {matches.map(([c, n]) => (
                    <option key={c} value={c}>
                      {n} · {c}
                    </option>
                  ))}
                </select>
              )}
              <div className="row">
                <input
                  placeholder="고유번호 8자리"
                  value={code}
                  onChange={(e) => {
                    select(e.target.value);
                    title("");
                    load([]);
                  }}
                />
                <select
                  value={basis}
                  onChange={(e) => {
                    change(e.target.value);
                    load([]);
                  }}
                >
                  <option value="CFS">연결</option>
                  <option value="OFS">별도</option>
                </select>
                <button
                  disabled={!/^\d{8}$/.test(code)}
                  onClick={() => run(accounts)}
                >
                  {d.year}년 조회
                </button>
              </div>
            </>
          )}
          {busy && <p>읽는 중…</p>}
          {message && <p className={busy ? "" : "error"}>{message}</p>}
          {chosen && (
            <>
              <div className="row">
                <select
                  value={idx}
                  onChange={(e) => {
                    skip([]);
                    assign(-1);
                    choose(+e.target.value);
                  }}
                >
                  {list.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {!ev && (
                  <>
                    <select
                      value={scale}
                      onChange={(e) => {
                        skip([]);
                        unit(+e.target.value);
                      }}
                    >
                      {[
                        [1, "억원"],
                        [0.01, "백만원"],
                        [0.0001, "만원"],
                        [0.00001, "천원"],
                        [1e-8, "원"],
                      ].map(([v, n]) => (
                        <option key={v} value={v}>
                          {n}
                        </option>
                      ))}
                    </select>
                    <select
                      value={+rev}
                      onChange={(e) => {
                        skip([]);
                        flip(!!+e.target.value);
                      }}
                    >
                      <option value="0">오래된 순</option>
                      <option value="1">최신순</option>
                    </select>
                  </>
                )}
              </div>
              {/xlsx$/i.test(source) && (
                <label>
                  기준연도 금액 열
                  <select
                    value={column}
                    onChange={(e) => (skip([]), assign(+e.target.value))}
                  >
                    <option value="-1">자동 인식</option>
                    {Array.from(
                      {
                        length: chosen.rows.reduce(
                          (n, r) => Math.max(n, r.length),
                          0,
                        ),
                      },
                      (_, i) => (
                        <option key={i} value={i}>
                          {letter(i)}열
                        </option>
                      ),
                    )}
                  </select>
                </label>
              )}
              {ev ? (
                <>
                  <h3>
                    {ev.company} · {ev.basis} · {ev.facts.length}개 계정
                  </h3>
                  {same && (
                    <div className="noteBox">
                      <b>
                        이전 자료와 대조 · 공통 금액 {checks.length}개 중{" "}
                        {checks.filter((x) => x.diff).length}개 차이
                      </b>
                      {checks
                        .filter((x) => x.diff)
                        .map((x) => (
                          <p key={x.name + x.year}>
                            {x.year}년 {x.name}　{x.a} → {x.b}억
                          </p>
                        ))}
                      <p>
                        서로 다른 공시 단위의 반올림 차이도 포함합니다. 한쪽에
                        없는 항목은 비교하지 않습니다.
                      </p>
                      <label className="row">
                        <input
                          style={{ width: 18, flex: "none" }}
                          type="checkbox"
                          checked={preserve}
                          onChange={(e) => keep(e.target.checked)}
                        />
                        기존 추정 가정 유지
                      </label>
                    </div>
                  )}
                  <SourceTable e={ev} />
                  <p>
                    적용하면 기존 실적과 현금·유형자산을 교체합니다. 누락된
                    실적은 비워두고 현금 미인식 시 0으로 가정합니다. 비율 모델은
                    가능한 경우 2년 연평균 성장률(또는 전년 성장률)과 최근
                    영업이익률을 5년에 적용합니다. 차입금과 가정은 별도로
                    확인하세요.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    {view === "표 붙여넣기"
                      ? "인식한 연도를 우선하며 E·F 추정 열은 제외합니다."
                      : "엑셀 자동 인식은 연도 기준입니다. 연도 미인식 또는 열 직접 지정 시 숫자 위치를 사용합니다."}{" "}
                    체크한 값만 적용합니다. 화살표 왼쪽은 기존 값입니다. 빈칸은
                    유지됩니다.
                    <button
                      type="button"
                      onClick={() =>
                        skip(
                          parsed.flatMap((r, i) =>
                            r.flatMap((_, j) =>
                              old[i][j] !== "" ? [i + "-" + j] : [],
                            ),
                          ),
                        )
                      }
                    >
                      빈칸만 채우기
                    </button>
                    <button type="button" onClick={() => skip([])}>
                      전체 선택
                    </button>
                  </p>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>인식 결과 · 억원</th>
                          {[-2, -1, 0].map((j) => (
                            <th key={j}>{d.year + j}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {parsed.map((row, i) => (
                          <tr key={i}>
                            <td>{names[i]}</td>
                            {row.map((x, j) => (
                              <td key={j}>
                                {(i > 1 && j < 2) || !x ? (
                                  "–"
                                ) : (
                                  <label
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 5,
                                    }}
                                  >
                                    <input
                                      style={{ width: 16, height: 16 }}
                                      type="checkbox"
                                      aria-label={
                                        names[i] + " " + (d.year + j - 2)
                                      }
                                      checked={!!values[i][j]}
                                      onChange={(e) => {
                                        const k = i + "-" + j;
                                        skip(
                                          e.target.checked
                                            ? excluded.filter((v) => v !== k)
                                            : [...excluded, k],
                                        );
                                      }}
                                    />
                                    {old[i][j] !== "" && old[i][j] !== x
                                      ? old[i][j] + " → "
                                      : ""}
                                    {x}
                                  </label>
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {!count && !excluded.length ? (
                <p>
                  인식 가능한 계정이 없습니다. 다른 시트나 페이지를 선택하세요.
                </p>
              ) : (
                <button
                  className="primary"
                  disabled={!count}
                  onClick={() => {
                    if (
                      !ev &&
                      (d.evidence ||
                        d.docs.length ||
                        Object.keys(d.answers).length ||
                        JSON.stringify(d.quality) !==
                          JSON.stringify(blankQuality())) &&
                      !confirm(
                        "직접 자료를 적용하면 기존 공시 연결, 비교 자료, 실사 답변, 이익 조정이 초기화됩니다. 계속할까요?",
                      )
                    )
                      return;
                    if (ev) {
                      if (
                        (d.name || d.history[0][2]) &&
                        !confirm(
                          "현재 실적을 교체합니다. 차입금과 투자 조건, 사업 수식은 유지되며 다른 공시 기준이면 실사 답변, 비교 자료와 이익 조정 내역이 초기화됩니다. 다른 기업이라면 새 분석으로 시작하세요.",
                        )
                      )
                        return;

                      const a = values[0],
                        b = values[1],
                        params = d.params.map((r) => r.slice());
                      if (!(same && preserve) && !d.plan && +a[2] > 0 && b[2]) {
                        const margin = (+b[2] / +a[2]) * 100;
                        if (margin >= -1000 && margin <= 100)
                          params[1].fill(margin.toFixed(3));
                        const growth =
                          +a[0] > 0
                            ? Math.sqrt(+a[2] / +a[0]) - 1
                            : +a[1] > 0
                              ? +a[2] / +a[1] - 1
                              : NaN;
                        if (Number.isFinite(growth) && growth <= 10)
                          params[0].fill((growth * 100).toFixed(3));
                      }
                      patch({
                        name: ev.company || d.name,
                        year: ev.year,
                        history: values.slice(0, 2),
                        cash: values[2][2] || "0",
                        fixed: values[3][2],
                        evidence: ev,
                        docs: same ? d.docs : [],
                        quality: same ? d.quality : blankQuality(),
                        answers: same ? d.answers : {},
                        params,
                        source: source + " · " + chosen.name,
                      });
                    } else
                      patch({
                        evidence: null,
                        docs: [],
                        quality: blankQuality(),
                        answers: {},
                        history: d.history.map((r, i) =>
                          r.map((v, j) => values[i][j] || v),
                        ),
                        cash: values[2][2] || d.cash,
                        fixed: values[3][2] || d.fixed,
                        source:
                          source +
                          " · " +
                          chosen.name +
                          (column >= 0 ? " · " + letter(column) + "열" : ""),
                        name:
                          view === "DART 검색" && company ? company : d.name,
                      });
                    set("");

                    load([]);
                  }}
                >
                  {ev?.notes
                    ? "실적과 주석 발췌 적용"
                    : ev
                      ? "실적 및 추정 가정 적용"
                      : "선택한 " + count + "개 적용"}
                </button>
              )}
            </>
          )}
        </fieldset>
      )}
    </>
  );
}
