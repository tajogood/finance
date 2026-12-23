"use client";
import { useState } from "react";
import {
  Star,
  ClipboardCheck,
  ChartColumn,
  Scale,
  FileCheck2,
  Download,
} from "lucide-react";
import { keys, tie, type Evidence } from "./evidence";
import { forecast, type Model } from "./model";
import { cases, indicators, hurdle, number, percent, stages } from "./analysis";
type Props = { d: Model; patch: (a: Partial<Model>) => void };
type Entry = { id: string; data: Model; updated: number; version: number };
export function SourceTable({ e }: { e: Evidence }) {
  const years = [0, 1, 2];
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>공시 항목 · 억원</th>
              {years.map((j) => (
                <th key={j}>{e.year - 2 + j}</th>
              ))}
              <th>출처 · 원문 단위</th>
            </tr>
          </thead>
          <tbody>
            {[...e.facts]
              .sort((a, b) => keys.indexOf(a.name) - keys.indexOf(b.name))
              .map((f) => (
                <tr key={f.name}>
                  <td>
                    {f.name}
                    <small className="sub">{f.label}</small>
                  </td>
                  {f.values.map((v, j) => (
                    <td key={j} title={v ? number(+v, 8) + "억원" : "미인식"}>
                      {v ? number(+v) : "–"}
                    </td>
                  ))}
                  <td>
                    {f.page
                      ? f.page + "쪽"
                      : e.basis === "가상 사례"
                        ? "연습용"
                        : "DART"}{" "}
                    · {f.unit}
                  </td>
                </tr>
              ))}
            <tr className="check">
              <td>자산 − 부채 − 자본</td>
              {years.map((j) => (
                <td key={j}>
                  {tie(e, j) === null ? "–" : number(tie(e, j)!, 8)}
                </td>
              ))}
              <td>대차 검증</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        – 표시는 미인식 또는 미공시입니다. 모델을 저장하면 추출 숫자와 주석
        발췌가 포함됩니다. 원본 PDF는 저장하지 않습니다.
      </p>
    </>
  );
}
export function Snapshot({ d, print = false }: { d: Model; print?: boolean }) {
  const a = indicators(d),
    e = d.evidence;
  return (
    <div className="snapshot">
      <div className="line">
        <h2>
          <FileCheck2 />
          실적 분석
        </h2>
        <small>
          {d.year}년 · {e?.basis || "입력 기준"}
        </small>
      </div>
      <div className="stats">
        {[
          ["매출 증가율", a.growth],
          ["영업이익률", a.margin],
          ["부채비율", a.leverage],
          ["유동비율", a.liquid],
        ].map(([k, x]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{percent(+x)}</b>
          </div>
        ))}
      </div>
      {a.notes.map((n) => (
        <p key={n} className="notice">
          {n}
        </p>
      ))}
      {e &&
        (print ? (
          <SourceTable e={e} />
        ) : (
          <details>
            <summary>공시 원문 대조 · {e.facts.length}개 항목</summary>
            <SourceTable e={e} />
          </details>
        ))}
    </div>
  );
}
export function Scenarios({
  d,
  patch,
  print = false,
}: Props & { print?: boolean }) {
  const data = cases(d),
    max = Math.max(1, ...data.map((x) => Math.abs(x.f?.equity || 0))),
    root = hurdle(d);
  return (
    <div className="scenario">
      <h2>
        <Scale />
        가격 검토 · 5년 DCF
      </h2>
      {!print && (
        <div className="fields">
          <label>
            제시 지분가치 · 100% 기준 (억원)
            <input
              placeholder="가격을 입력하세요"
              type="number"
              min="0"
              value={d.ask || ""}
              onChange={(e) => patch({ ask: e.target.value })}
            />
          </label>
          <label>
            시나리오 변동폭 (%p)
            <input
              type="number"
              min="0"
              max="20"
              step=".5"
              value={d.swing ?? "2"}
              onChange={(e) => patch({ swing: e.target.value })}
            />
          </label>
        </div>
      )}
      <p>
        {d.plan
          ? "상방은 할인율 인하, 하방은 인상입니다."
          : "5개년 매출 성장률과 영업이익률을 동시에 조정합니다."}{" "}
        기준 대비 ±{d.swing || "0"}%p · 단위 억원
      </p>
      {data.map(({ name, f }, i) => (
        <div className="case" key={i}>
          <b>{name}</b>
          <div className="track">
            <i
              style={{
                width: (Math.abs(f?.equity || 0) / max) * 100 + "%",
                background:
                  f && f.equity < 0
                    ? "#bc4f47"
                    : ["#9baec7", "#315cec", "#189b89"][i],
              }}
            />
          </div>
          <b>{f ? number(f.equity) : "범위 밖"}</b>
        </div>
      ))}
      <small>막대는 지분가치의 절댓값입니다. 음수는 빨강으로 표시합니다.</small>
      {+d.ask > 0 && (
        <div className="noteBox">
          <b>
            제시가 {number(+d.ask)}억 · 기준 평가액과의 차이{" "}
            {percent(100 * (forecast(d).equity / +d.ask - 1))}
          </b>
          <p>
            {d.plan
              ? "수식 모델은 사업 변수를 직접 조정해 제시가와 비교하세요."
              : root == null
                ? "연간 성장률 −50%~100%에서 단일 해를 확인할 수 없습니다."
                : "다른 조건이 같을 때 제시가에 맞는 5년간 연 매출 성장률은 " +
                  percent(root) +
                  "입니다."}
          </p>
          {root != null && !print && (
            <button
              onClick={() =>
                patch({
                  params: [
                    Array(5).fill(root.toFixed(5)),
                    ...d.params.slice(1),
                  ],
                })
              }
            >
              필요 성장률을 현재 추정에 적용
            </button>
          )}
        </div>
      )}
      {data.some((x) => x.f && x.f.tv <= 0) && (
        <p className="error">
          잔존가치가 0 이하인 시나리오는 영구성장 가정을 재검토하세요.
        </p>
      )}
    </div>
  );
}
export function Review({ d, patch }: Props) {
  return (
    <section>
      <div className="line">
        <h2>
          <ClipboardCheck />
          투자 검토 기록
        </h2>
        <button onClick={() => patch({ star: !d.star })}>
          <Star fill={d.star ? "#ffc449" : "none"} />
          {d.star ? "관심 해제" : "관심 등록"}
        </button>
      </div>
      <div className="fields">
        <label>
          검토 단계
          <select
            value={d.stage}
            onChange={(e) => patch({ stage: e.target.value })}
          >
            {stages.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <textarea
        maxLength={3000}
        value={d.memo || ""}
        onChange={(e) => patch({ memo: e.target.value })}
        placeholder="투자 근거, 핵심 리스크, 다음 미팅에서 확인할 질문을 적으세요."
      />
      <small>모델 저장 시 함께 보관되며 검토보고서에 포함됩니다.</small>
    </section>
  );
}
function measures(d: Model) {
  const a = indicators(d),
    f = forecast(d);
  return [
    d.year + " · " + (d.evidence?.basis || "입력"),
    number(+d.history[0][2]),
    percent(a.growth),
    percent(a.margin),
    percent(a.leverage),
    percent(a.liquid),
    number(f.years[4].rev),
    number(f.ev),
    number(f.equity),
    d.ask ? number(+d.ask) : "–",
    d.ask ? percent(100 * (f.equity / +d.ask - 1)) : "–",
    d.stage || stages[0],
  ];
}
export function Desk({
  items,
  open,
}: {
  items: Entry[];
  open: (e: Entry) => void;
}) {
  const [ids, pick] = useState<string[]>([]),
    [stage, filter] = useState("전체"),
    [fav, star] = useState(false),
    [sort, order] = useState("최신순");
  const visible = items
    .filter(
      ({ data: d }) =>
        (!fav || d.star) &&
        (stage === "전체" || (d.stage || stages[0]) === stage),
    )
    .sort((a, b) =>
      sort === "최신순"
        ? b.updated - a.updated
        : sort === "지분가치순"
          ? forecast(b.data).equity - forecast(a.data).equity
          : (indicators(b.data).margin || 0) - (indicators(a.data).margin || 0),
    );
  const selected = visible.filter((x) => ids.includes(x.id));
  const labels = [
    "기준연도 · 구분",
    "매출",
    "매출 증가율",
    "영업이익률",
    "부채비율",
    "유동비율",
    "5년 차 매출",
    "영업가치",
    "지분가치",
    "제시 지분가치",
    "평가액 ÷ 제시가 − 1",
    "검토 단계",
  ];
  const body = selected.map((x) => measures(x.data));
  const rows = [
    ["항목 · 억원", ...selected.map(({ data: d }) => d.name + " / " + d.label)],
    ...labels.map((v, j) => [v, ...body.map((a) => a[j])]),
  ];
  function download() {
    const csv = rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              (/^[\s]*[=+@-]/.test(v) && !/^-[\d,.]+%?$/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "Larix-기업비교.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  return (
    <>
      <div className="deskFilters">
        <button className={fav ? "primary" : ""} onClick={() => star(!fav)}>
          <Star />
          관심 기업
        </button>
        <select value={stage} onChange={(e) => filter(e.target.value)}>
          {["전체", ...stages].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => order(e.target.value)}>
          {["최신순", "지분가치순", "영업이익률순"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button className="right" onClick={() => pick([])}>
          선택 해제
        </button>
      </div>
      <p>기업 또는 시나리오를 최대 4개 선택하면 나란히 비교할 수 있습니다.</p>
      <div className="scroll">
        <table className="deal">
          <thead>
            <tr>
              {[
                "기업 / 시나리오",
                "단계",
                "기준",
                "매출 · 억원",
                "영업이익률",
                "지분가치 · 억원",
                "수정일",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((x) => (
              <tr key={x.id}>
                <td>
                  <div className="row">
                    <input
                      type="checkbox"
                      aria-label={x.data.name + " 비교"}
                      checked={ids.includes(x.id)}
                      disabled={!ids.includes(x.id) && ids.length >= 4}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...ids, x.id]
                            : ids.filter((k) => k !== x.id),
                        )
                      }
                    />
                    <button className="link" onClick={() => open(x)}>
                      {x.data.star ? "★ " : ""}
                      {x.data.name} · {x.data.label}
                    </button>
                  </div>
                </td>
                <td>{x.data.stage || stages[0]}</td>
                <td>{x.data.year}</td>
                <td>{number(+x.data.history[0][2])}</td>
                <td>{percent(indicators(x.data).margin)}</td>
                <td>{number(forecast(x.data).equity)}</td>
                <td>{new Date(x.updated).toLocaleDateString("ko-KR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!visible.length && <p>이 조건에 맞는 모델이 없습니다.</p>}
      {selected.length >= 2 && (
        <div className="compare">
          <div className="line">
            <h2>
              <ChartColumn />
              기업·시나리오 비교
            </h2>
            <button onClick={download}>
              <Download />
              비교표 CSV
            </button>
          </div>
          <p>연도와 연결·별도 기준, 추정 가정이 같은지 확인하세요.</p>
          <div className="scroll">
            <table>
              <tbody>
                {rows.map((r) => (
                  <tr key={r[0]}>
                    {r.map((s, i) => (
                      <td key={i}>{s}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
