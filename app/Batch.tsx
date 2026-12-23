"use client";
import { useState, useEffect, useRef } from "react";
import { keys } from "./evidence";
import { sheets } from "./imports";
import {
  analyze,
  goodSeries,
  kinds,
  norm,
  parseBook,
  scales,
  type Row,
  type Point,
} from "./periods";
import type { Model } from "./model";
import { blankQuality } from "./quality";
type Props = { d: Model; patch: (p: Partial<Model>) => void };
const fmt = (v: string) =>
  v === ""
    ? "—"
    : Number(v).toLocaleString("ko-KR", { maximumFractionDigits: 4 });
const pct = (a: string, b: string) =>
  a && +b > 0 ? ((+a / +b) * 100).toFixed(1) + "%" : "—";
const key = (p: Point) => p.year + (p.q ? " " + kinds[p.q] : "년");
function Trends({ rows }: { rows: Row[] }) {
  const { annual, quarter, cumulative, ttm, conflicts, warnings } =
    analyze(rows);
  const [all, expand] = useState(false);
  if (conflicts.length)
    return (
      <div className="error">
        같은 기간 값이 다릅니다. 행을 제외하거나 금액을 수정하세요.{" "}
        {conflicts.join(" · ")}
      </div>
    );
  const full = annual.filter((p) => +p.v[0] > 0),
    a = full[0],
    b = full.at(-1);
  const peak = Math.max(...quarter.map((p) => Math.abs(+p.v[0])), 0);
  return (
    <div className="periods">
      <h3>통합 실적 · 억원</h3>
      <div className="stats book">
        {[
          ["연간 / 분기", annual.length + "년 / " + quarter.length + "개"],
          [
            "매출 연평균 성장률",
            a && b && a !== b
              ? (
                  (Math.pow(+b.v[0] / +a.v[0], 1 / (b.year - a.year)) - 1) *
                  100
                ).toFixed(1) + "%"
              : "—",
          ],
          ["최근 4분기 매출", fmt(ttm[0])],
          ["최근 4분기 영업이익", fmt(ttm[1])],
        ].map(([l, v]) => (
          <div key={l}>
            <small>{l}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      {warnings.length > 0 && (
        <p className="error">
          {warnings.join(" · ")} · 연간·누적·단독 분기 원본을 확인하세요.
        </p>
      )}
      <button onClick={() => expand(!all)}>
        {all ? "핵심 계정만" : "전체 계정 보기"}
      </button>
      <button
        onClick={() => {
          const csv = [
            ["기간", ...keys, "계산 항목"],
            ...[...annual, ...quarter, ...cumulative].map((p) => [
              key(p),
              ...p.v,
              p.calc.map((i) => keys[i]).join(" / "),
            ]),
          ]
            .map((row) => row.join(","))
            .join("\r\n");
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
          );
          a.download = "통합재무분석_억원.csv";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}
      >
        통합 CSV 저장
      </button>
      {[annual, quarter, cumulative].map((points, n) =>
        points.length ? (
          <div key={n}>
            <h3>{["연간", "단독 분기", "누적"][n]} 추이</h3>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>기간</th>
                    <th>매출</th>
                    <th>전년 대비</th>
                    {n === 1 && <th>전 분기 대비</th>}
                    <th>영업이익</th>
                    <th>영업이익률</th>
                    {(all ? keys.slice(2) : [keys[9], keys[10], keys[2]]).map(
                      (x) => (
                        <th key={x}>{x}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => {
                    const cell = (i: number) => (
                      <td
                        key={i}
                        style={
                          n === 1 && i === 0 && peak
                            ? {
                                background:
                                  "linear-gradient(to right,#def4ee " +
                                  (Math.abs(+p.v[i]) / peak) * 100 +
                                  "%, transparent 0)",
                              }
                            : undefined
                        }
                      >
                        {fmt(p.v[i])}
                        {p.calc.includes(i) ? "*" : ""}
                      </td>
                    );
                    const change = (prev?: Point) =>
                      p.v[0] && prev && +prev.v[0] > 0
                        ? pct(String(+p.v[0] - +prev.v[0]), prev.v[0])
                        : "—";
                    return (
                      <tr key={key(p)}>
                        <td>{key(p)}</td>
                        {cell(0)}
                        <td>
                          {change(
                            points.find(
                              (x) => x.year === p.year - 1 && x.q === p.q,
                            ),
                          )}
                        </td>
                        {n === 1 && (
                          <td>
                            {change(
                              points.find(
                                (x) =>
                                  x.year * 4 + x.q === p.year * 4 + p.q - 1,
                              ),
                            )}
                          </td>
                        )}
                        {cell(1)}
                        <td>{pct(p.v[1], p.v[0])}</td>
                        {(all
                          ? keys.map((_, i) => i).slice(2)
                          : [9, 10, 2]
                        ).map(cell)}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null,
      )}
      <small>
        * 누적 차감 또는 분기 합산 등으로 계산한 값입니다. — 자료 부족 · 잔액은
        기말 기준입니다. 최근 4분기는 연속 실적만 집계합니다.
      </small>
    </div>
  );
}
export default function Batch({
  d,
  patch,
  files,
  close,
}: { files: File[]; close: () => void } & Props) {
  const [editing, edit] = useState(!!files.length),
    [rows, set] = useState<Row[]>(d.series?.rows || []),
    [name, title] = useState(d.name || d.series?.company || ""),
    [basis, choose] = useState(d.series?.basis || "연결"),
    [busy, spin] = useState(""),
    [errors, report] = useState<string[]>([]),
    [skip, exclude] = useState<number[]>([]),
    [confirmUnknown, confirmName] = useState(false);
  async function load(input: File[]) {
    if (!input.length) return;
    const add: Row[] = [],
      bad: string[] = [];
    for (const [i, f] of input.entries()) {
      const label = i + 1 + " / " + input.length + " · " + f.name;
      spin(label);
      try {
        const list = parseBook(
          f.name,
          await sheets(f, (t) => spin(label + " · " + t)),
        );
        if (!list.length)
          throw Error(
            "계정 인식 실패 · 연도와 계정명이 있는 엑셀을 이용하세요.",
          );
        add.push(...list);
      } catch (e) {
        bad.push(f.name + " · " + (e as Error).message);
      }
    }
    const first = add.find((r) => r.company)?.company;
    if (!name && !d.name && first) title(first);
    if (!rows.length && add.length && add.every((r) => r.basis === "별도"))
      choose("별도");
    set((old) => [...old, ...add]);
    confirmName(false);
    report(bad);
    spin("");
  }
  const loaded = useRef<File[] | null>(null);
  useEffect(() => {
    if (files.length && loaded.current !== files) {
      loaded.current = files;
      if (!editing) {
        set(d.series?.rows || []);
        exclude([]);
        title(d.name);
        choose(d.series?.basis || "연결");
      }
      edit(true);
      void load(files);
    }
  }, [files]);
  const selected = rows.filter(
    (r, i) => !skip.includes(i) && (!r.basis || r.basis === basis),
  );
  const series = {
    company: name.trim(),
    basis,
    rows: selected.map((r) => ({ ...r, basis })),
  };
  const unknown = selected.some((r) => !r.company || !r.basis);
  const problem = !selected.length
    ? "분석할 파일을 선택하세요."
    : !name.trim()
      ? "기업명을 입력하세요."
      : d.name && norm(d.name) !== norm(name)
        ? "현재 기업과 다릅니다. 새 분석에서 시작하세요."
        : selected.some((r) => r.company && norm(r.company) !== norm(name))
          ? "다른 기업의 자료를 제외하세요."
          : selected.length > 120
            ? "기간별 원본 행은 최대 120개입니다."
            : !goodSeries(series)
              ? "연도, 기간, 단위를 확인하세요."
              : selected.some((r) => !r.v.some(Boolean))
                ? "빈 행을 제외하세요."
                : "";
  const result = analyze(selected);
  const annual = result.annual.filter((p) => p.v[0] && p.v[1]);
  const last = annual.at(-1);
  function apply(sync: boolean) {
    const change: Partial<Model> = { series, name: name.trim() };
    if (sync && last) {
      if (
        !confirm(
          "최근 연간 실적으로 3개년 평가 입력을 교체합니다. 기존 공시·주석 연결, 실사 답변, 비교 자료와 이익 조정은 초기화됩니다. 차입금과 추정 가정은 유지됩니다.",
        )
      )
        return;
      Object.assign(change, {
        year: last.year,
        history: [0, 1].map((i) =>
          [-2, -1, 0].map(
            (j) =>
              result.annual.find((p) => p.year === last.year + j)?.v[i] || "",
          ),
        ),
        cash: last.v[2] || "0",
        fixed: last.v[3],
        docs: [],
        answers: {},
        quality: blankQuality(),
        evidence: {
          company: name.trim(),
          basis,
          year: last.year,
          facts: keys.flatMap((label, i) => {
            const values = [-2, -1, 0].map(
              (j) =>
                result.annual.find((p) => p.year === last.year + j)?.v[i] || "",
            );
            return values.some(Boolean)
              ? [{ name: label, label, unit: "억원", page: 0, values }]
              : [];
          }),
        },
        source: "통합 실적 · " + basis + " · " + last.year,
      });
    }
    patch(change);
    edit(false);
    close();
  }
  const update = (i: number, v: Partial<Row>) =>
    set((old) => old.map((r, j) => (i === j ? { ...r, ...v } : r)));
  const scale = (r: Row, u: string) => ({
    ...r,
    unit: u,
    v: r.v.map((v) =>
      v === ""
        ? ""
        : String(+((+v / (scales[r.unit] || 1)) * scales[u]).toFixed(8)),
    ),
  });
  const units = (
    <>
      <option value="" disabled>
        단위 선택
      </option>
      {Object.keys(scales).map((u) => (
        <option key={u}>{u}</option>
      ))}
    </>
  );
  return (
    <div className="batch">
      {!editing && (
        <>
          <button
            className="primary"
            onClick={() => {
              edit(true);
              set(d.series?.rows || []);
              title(d.name);
              choose(d.series?.basis || "연결");
              confirmName(false);
              exclude([]);
              report([]);
            }}
          >
            여러 파일 통합 분석{d.series ? " · 자료 추가" : ""}
          </button>
          {d.series && (
            <>
              <h3>
                {d.series.company} · {d.series.basis}
              </h3>
              <Trends rows={d.series.rows} />
            </>
          )}
        </>
      )}
      {editing && (
        <fieldset className="inset" disabled={!!busy}>
          <div className="line">
            <h3>한 기업 · 여러 연도와 분기</h3>
            <button
              onClick={() => {
                edit(false);
                close();
              }}
            >
              닫기
            </button>
          </div>
          <p>
            재무제표 엑셀과 텍스트 PDF를 함께 선택하세요. 파일당 20MB 이하 · PDF
            첫 600쪽. 열 제목 예시 2023년, 2024Q1, 2024년 반기, 2024년 3분기
            누적.
          </p>
          <input
            type="file"
            accept=".pdf,.xlsx"
            multiple
            onChange={(e) => {
              load(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
          <p role="status">{busy}</p>
          {errors.map((e, i) => (
            <p className="error" key={i}>
              {e}
            </p>
          ))}
          <div className="fields">
            <label>
              기업명
              <input
                value={name}
                maxLength={80}
                onChange={(e) => {
                  title(e.target.value);
                  confirmName(false);
                }}
              />
            </label>
            <label>
              보고 기준
              <select
                value={basis}
                onChange={(e) => {
                  choose(e.target.value);
                  confirmName(false);
                }}
              >
                <option>연결</option>
                <option>별도</option>
              </select>
            </label>
            <label>
              미확인 단위 일괄 지정
              <select
                value=""
                onChange={(e) => {
                  const u = e.target.value;
                  set(rows.map((r) => (r.unit ? r : scale(r, u))));
                }}
              >
                {units}
              </select>
            </label>
          </div>
          {!!rows.length && (
            <>
              <p>
                선택 {selected.length} / {rows.length}행 · 다른 보고 기준은
                제외됩니다. 금액을 누르면 억원 기준으로 수정할 수 있습니다.
              </p>
              <div className="scroll batchrows">
                <table>
                  <thead>
                    <tr>
                      {[
                        "선택",
                        "출처 · 기업",
                        "기준",
                        "연도",
                        "기간",
                        "원본 단위",
                        "인식 금액 · 억원",
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr
                        key={i}
                        style={{
                          opacity:
                            skip.includes(i) || (r.basis && r.basis !== basis)
                              ? 0.5
                              : 1,
                        }}
                      >
                        <td>
                          <input
                            type="checkbox"
                            aria-label={r.file}
                            checked={
                              !skip.includes(i) &&
                              (!r.basis || r.basis === basis)
                            }
                            disabled={!!r.basis && r.basis !== basis}
                            onChange={(e) =>
                              exclude(
                                e.target.checked
                                  ? skip.filter((j) => i !== j)
                                  : [...skip, i],
                              )
                            }
                          />
                        </td>
                        <td>
                          {r.file}
                          <br />
                          {r.company || "기업 미확인"}
                        </td>
                        <td>{r.basis || "미확인"}</td>
                        <td>
                          <input
                            type="number"
                            aria-label="연도"
                            value={r.year || ""}
                            onChange={(e) =>
                              update(i, { year: +e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <select
                            aria-label="기간"
                            value={r.kind}
                            onChange={(e) =>
                              update(i, { kind: +e.target.value })
                            }
                          >
                            <option value={-1}>기간 확인</option>
                            {kinds.map((x, j) => (
                              <option key={x} value={j}>
                                {x}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            aria-label="단위"
                            value={r.unit}
                            onChange={(e) =>
                              update(i, scale(r, e.target.value))
                            }
                          >
                            {units}
                          </select>
                        </td>
                        <td>
                          <details>
                            <summary>
                              {r.v
                                .map((v, j) =>
                                  v ? keys[j] + " " + fmt(v) : "",
                                )
                                .filter(Boolean)
                                .slice(0, 2)
                                .join(" · ") || "비어 있음"}
                            </summary>
                            {r.v.map((v, j) =>
                              v !== "" ? (
                                <label key={j}>
                                  {keys[j]}
                                  <input
                                    type="number"
                                    step="any"
                                    defaultValue={v}
                                    key={v}
                                    onBlur={(e) =>
                                      update(i, {
                                        v: r.v.map((x, k) =>
                                          k === j ? e.target.value : x,
                                        ),
                                      })
                                    }
                                  />
                                </label>
                              ) : null,
                            )}
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {unknown && (
                <label className="row">
                  <input
                    type="checkbox"
                    checked={confirmUnknown}
                    onChange={(e) => confirmName(e.target.checked)}
                  />
                  기업명 또는 기준이 없는 행도 {name} {basis} 자료로
                  확인했습니다.
                </label>
              )}
              {problem ? (
                <p className="error">{problem}</p>
              ) : (
                <Trends rows={selected} />
              )}
              <fieldset
                disabled={
                  !!problem ||
                  !!result.conflicts.length ||
                  !!result.warnings.length ||
                  (unknown && !confirmUnknown)
                }
                className="dealbar"
              >
                <button onClick={() => apply(false)}>통합 분석만 반영</button>
                {last && (
                  <button className="primary" onClick={() => apply(true)}>
                    {last.year}년 기준 가치평가에도 적용
                  </button>
                )}
              </fieldset>
              <small>
                통합 분석은 원본 파일 없이 기간별 수치를 저장합니다. 가치평가는
                연간 매출과 영업이익이 있는 최근 연도와 직전 2년만 사용합니다.
                현금 누락 시 0으로 반영됩니다.
              </small>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
