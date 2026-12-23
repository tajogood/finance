"use client";
import { useState } from "react";
import type { Model } from "./model";
import { sheets, detect } from "./imports";
import { reconcile, documentRow, type DocumentRow } from "./reconcile";
import { number as n } from "./analysis";
export default function Compare({
  d,
  patch,
}: {
  d: Model;
  patch?: (x: Partial<Model>) => void;
}) {
  const [status, set] = useState(""),
    [loading, wait] = useState(false),
    [pending, stage] = useState<DocumentRow[]>([]);
  const [unit, units] = useState("1");
  const results = reconcile(d);
  async function receive(files: File[]) {
    if (!files.length) return;
    if (files.length + (d.docs?.length || 0) > 6) {
      set("비교 문서는 최대 6개입니다.");
      return;
    }
    const added: DocumentRow[] = [],
      errors: string[] = [];
    wait(true);
    for (const file of files) {
      try {
        const parts = await sheets(file, (x) => set(file.name + " · " + x));
        const ev =
          parts.find(
            (p) => p.evidence && p.evidence.basis === d.evidence?.basis,
          )?.evidence || parts.find((p) => p.evidence)?.evidence;
        if (ev) {
          added.push(documentRow(file.name, ev));
          continue;
        }
        const candidates = parts
          .map((p) => ({
            name: p.name,
            values: detect(p.rows, false, +unit, d.year).map((row) =>
              row[2] ? Number(row[2]) : null,
            ),
          }))
          .sort(
            (a, b) =>
              b.values.filter((v) => v != null).length -
              a.values.filter((v) => v != null).length,
          );
        const best = candidates[0];
        if (!best?.values.some((v) => v != null)) throw Error("인식 계정 없음");
        added.push({
          name: (file.name + " · " + best.name + " · 환산 " + unit).slice(
            0,
            120,
          ),
          company: "",
          basis: "",
          year: d.year,
          values: best.values,
          pages: [],
        });
      } catch (e) {
        errors.push(file.name + " " + (e as Error).message);
      }
    }
    wait(false);
    set(errors.join(" / "));
    stage(added);
  }
  if (!patch && !results.length) return null;
  return (
    <div className="cross">
      <h2>다중 문서 교차검증</h2>
      <p>
        기준 {d.name} · {d.year}년 · {d.evidence?.basis || "입력"} · 억원. 공통
        항목 차이가 0.005억원을 초과하면 표시합니다. 매출·영업이익은 현재 모델
        값, 나머지는 불러온 값과 현금·유형자산 수정값 기준입니다.
      </p>
      {patch && (
        <>
          <p>
            연간 사업보고서 PDF는 단위와 기준을 인식합니다. 일반 표·엑셀은
            계정이 가장 많이 인식된 시트에서 매출, 영업이익, 현금, 유형자산을
            추출합니다. 일반 표는 연도 열이 없으면 마지막 숫자를 사용하므로 원본
            확인 후 추가하세요. 원본 파일은 저장하지 않습니다.
          </p>
          <div className="fields">
            <label>
              일반 표·엑셀 원본 단위
              <select
                value={unit}
                disabled={loading}
                onChange={(e) => units(e.target.value)}
              >
                {["1", "0.01", "0.00001", "0.00000001"].map((x, i) => (
                  <option key={x} value={x}>
                    {["억원", "백만원", "천원", "원"][i]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              PDF · XLSX 최대 6개
              <input
                type="file"
                multiple
                accept=".xlsx,.pdf"
                disabled={loading || !!pending.length}
                onChange={(e) => {
                  receive(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <p role="status">{status}</p>
          {pending.map((a, i) => (
            <div key={i}>
              <strong>{a.name}</strong>
              <p>
                {a.values
                  .slice(0, 4)
                  .map(
                    (v, j) =>
                      ["매출", "영업이익", "현금", "유형자산"][j] +
                      " " +
                      (v == null ? "–" : n(v)),
                  )
                  .join(" · ")}
              </p>
              {a.pages.length ? (
                <p>
                  {a.company} · {a.year} · {a.basis}
                </p>
              ) : (
                <div className="fields">
                  <label>
                    원본 기업명
                    <input
                      maxLength={80}
                      value={a.company}
                      onChange={(e) =>
                        stage(
                          pending.map((x) =>
                            x === a ? { ...x, company: e.target.value } : x,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    원본 기준
                    <select
                      value={a.basis}
                      onChange={(e) =>
                        stage(
                          pending.map((x) =>
                            x === a ? { ...x, basis: e.target.value } : x,
                          ),
                        )
                      }
                    >
                      <option value="">선택</option>
                      {["연결", "별도", "입력", "가상 사례"].map((b) => (
                        <option key={b}>{b}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>
          ))}
          {!!pending.length && (
            <div className="dealbar">
              <button
                className="primary"
                disabled={pending.some((x) => !x.company.trim() || !x.basis)}
                onClick={() => {
                  patch({ docs: [...(d.docs || []), ...pending] });
                  stage([]);
                }}
              >
                연도·기준 확인 후 대조
              </button>
              <button onClick={() => stage([])}>취소</button>
            </div>
          )}
        </>
      )}
      {results.map((x) => (
        <details key={x.index} open={!patch || !!x.diffs.length}>
          <summary>
            {x.doc.name} ·{" "}
            {x.reason ||
              (!x.rows.length
                ? "공통 항목 없음"
                : "공통 " +
                  x.rows.length +
                  "개 · 차이 " +
                  x.diffs.length +
                  "개")}
          </summary>
          <p>
            {x.doc.company} · {x.doc.year}년 · {x.doc.basis}
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>항목</th>
                  <th>기준</th>
                  <th>비교</th>
                  <th>차이</th>
                  <th>위치</th>
                </tr>
              </thead>
              <tbody>
                {x.rows.map((r) => (
                  <tr key={r.account}>
                    <td>{r.account}</td>
                    <td>{n(r.a, 4)}</td>
                    <td>{n(r.b, 4)}</td>
                    <td style={{ color: r.diff ? "#b93521" : "inherit" }}>
                      {n(r.delta, 4)}
                    </td>
                    <td>{r.page ? r.page + "쪽" : "표"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {patch && (
            <button
              onClick={() =>
                patch({ docs: d.docs.filter((_, j) => j !== x.index) })
              }
            >
              비교에서 제외
            </button>
          )}
        </details>
      ))}
    </div>
  );
}
