"use client";
import Compare from "./Compare";
import Panel from "./Panel";
import { Acquisition, Diligence, Peers } from "./Investment";
import { Decision, Earnings, Excel } from "./Decision";
import { Brief } from "./Committee";
import { Snapshot, Scenarios } from "./Research";
import { useState } from "react";
import { fields, forecast, statements, issue, type Model } from "./model";
import { variable, solve, template } from "./drivers";
import { connect } from "./ImportPanel";
type Props = { d: Model; patch: (p: Partial<Model>) => void };
const fmt = (v: number) =>
  v.toLocaleString("ko-KR", { maximumFractionDigits: 3 });
function matrix(d: Model, rows: [string, number[]][]) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>항목 · 억원</th>
            {[1, 2, 3, 4, 5].map((i) => (
              <th key={i}>{d.year + i}E</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([l, r]) => (
            <tr key={l}>
              <td>{l}</td>
              {r.map((v, j) => (
                <td key={j}>{Math.abs(v) < 1e-8 ? 0 : fmt(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Drivers({ d, patch }: Props) {
  const p = d.plan,
    err = issue(d),
    out = p && !err ? solve(p, +d.history[0][2]) : [];
  return (
    <section>
      <div className="line">
        <h2>업종별 사업 모델</h2>
        <button
          onClick={() => {
            if (
              !p ||
              confirm("입력한 사업 수식을 해제하고 비율 방식으로 전환할까요?")
            )
              patch({
                plan: p ? null : template(d.industry, +d.history[0][2]),
              });
          }}
        >
          {p ? "비율 방식으로 전환" : d.industry + " 예시 적용"}
        </button>
      </div>
      <p>
        사업 수식을 적용하면 성장률과 영업이익률 대신 매출과 영업비용을 직접
        계산합니다. 모든 금액은 억원입니다.
      </p>
      {p && (
        <>
          <div className="fields">
            {(["sales", "cost"] as const).map((k) => (
              <label key={k}>
                {k === "sales" ? "매출 수식" : "영업비용 수식 · 감가상각 포함"}
                <input
                  value={p[k]}
                  maxLength={150}
                  onChange={(e) =>
                    patch({ plan: { ...p, [k]: e.target.value } })
                  }
                />
              </label>
            ))}
          </div>
          <p>
            변수명과 사칙연산, 괄호를 사용하세요. 전년매출과 연차를 참조할 수
            있습니다. 변수 수식을 비우면 연도별 입력값을 사용합니다. 예시 단가와
            비용은 직접 확인하세요.
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>변수명</th>
                  <th>수식</th>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <th key={i}>{d.year + i}</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {p.rows.map((r, i) => {
                  function update(x: Partial<typeof r>) {
                    patch({
                      plan: {
                        ...p!,
                        rows: p!.rows.map((v, j) =>
                          j === i ? { ...v, ...x } : v,
                        ),
                      },
                    });
                  }
                  return (
                    <tr key={i}>
                      <td>
                        <input
                          style={{ width: 104 }}
                          value={r.name}
                          onChange={(e) => update({ name: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          style={{ width: 130 }}
                          value={r.expression}
                          placeholder="직접 입력"
                          onChange={(e) =>
                            update({ expression: e.target.value })
                          }
                        />
                      </td>
                      {r.values.map((v, j) => (
                        <td key={j}>
                          {r.expression.trim() ? (
                            fmt(out[j]?.values[i] ?? 0)
                          ) : (
                            <input
                              style={{ width: 106 }}
                              type="number"
                              step="any"
                              value={v}
                              onChange={(e) =>
                                update({
                                  values: r.values.map((x, k) =>
                                    k === j ? e.target.value : x,
                                  ),
                                })
                              }
                            />
                          )}
                        </td>
                      ))}
                      <td>
                        <button
                          onClick={() =>
                            patch({
                              plan: {
                                ...p,
                                rows: p.rows.filter((_, j) => j !== i),
                              },
                            })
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
          <button
            disabled={p.rows.length >= 24}
            onClick={() =>
              patch({
                plan: {
                  ...p,
                  rows: [...p.rows, variable("변수" + (p.rows.length + 1), 0)],
                },
              })
            }
          >
            ＋ 변수 추가
          </button>
          {err ? (
            <p className="error">{err}</p>
          ) : (
            matrix(d, [
              ["매출액", out.map((y) => y.rev)],
              ["영업비용", out.map((y) => y.cost)],
            ])
          )}
        </>
      )}
    </section>
  );
}
export function Statements({ d, patch, ok }: Props & { ok: boolean }) {
  const s = statements(d),
    f = forecast(d);
  const col = (key: keyof (typeof s)[number]) => s.map((x) => x[key]);
  return (
    <>
      <section>
        <h2>기초 재무상태와 차입 조건</h2>
        <div className="fields">
          {(["fixed", "openingWC", "interest"] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  "기초 순유형자산 · 억원",
                  "기초 순운전자본 · 억원",
                  "연간 차입이자율 · %",
                ][i]
              }
              <input
                type="number"
                step="any"
                placeholder={i === 1 ? "첫해 비율로 추정" : "0"}
                value={d[k] || ""}
                onChange={(e) => patch({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <p>
          영업자산을 순액으로 표시한 간이 추정입니다. 기초 자본은 순자산에서
          차입금을 뺀 값이며, 추가 차입·상환 및 배당은 0으로 가정합니다.
        </p>
      </section>
      {ok && (
        <>
          <section>
            <h2>손익계산서 · PL</h2>
            {matrix(d, [
              ["매출액", f.years.map((y) => y.rev)],
              ["영업비용", col("cost")],
              ["영업이익", f.years.map((y) => y.op)],
              ["이자비용", col("interest")],
              ["법인세", col("tax")],
              ["순이익", col("net")],
            ])}
          </section>
          <section>
            <h2>현금흐름표 · CF</h2>
            {matrix(d, [
              ["순이익", col("net")],
              ["감가상각비", f.years.map((y) => y.dep)],
              ["운전자본 증가", f.years.map((y) => y.delta)],
              ["영업활동", col("cfo")],
              ["투자활동", col("invest")],
              ["재무활동", s.map(() => 0)],
              ["현금 증감", col("change")],
              ["기말 현금", col("cash")],
            ])}
          </section>
          <section>
            <h2>재무상태표 · BS</h2>
            {matrix(d, [
              ["현금", col("cash")],
              ["순운전자본", col("wc")],
              ["순유형자산", col("fixed")],
              ["순액 자산 합계", col("total")],
              ["이자발생부채", col("debt")],
              ["자본", col("equity")],
              ["대차 차이", col("check")],
            ])}
            {s.some((r) => r.cash < 0 || r.fixed < 0) && (
              <p className="error">
                현금 부족 또는 순유형자산 음수가 발생합니다. 조달 계획과
                감가상각 가정을 점검하세요.
              </p>
            )}
          </section>
        </>
      )}
    </>
  );
}
export function Report({ d, models, patch }: Props & { models: Model[] }) {
  const [pptError, setPptError] = useState(false);
  const [key, auth] = useState(""),
    [memo, set] = useState({ text: "", version: "" }),
    [busy, wait] = useState(false),
    [err, note] = useState("");
  const f = forecast(d),
    s = statements(d),
    version = JSON.stringify(d);
  async function ai() {
    wait(true);
    note("");
    try {
      const r = await connect({ kind: "ai", key, data: d });
      const result = (await r.json()) as { text: string };
      set({ text: result.text, version });
    } catch (e) {
      note((e as Error).message);
    } finally {
      wait(false);
      auth("");
    }
  }
  return (
    <>
      <section className="generative">
        <h2>AI 투자심사보고서</h2>
        <p>
          아래 심의 요약과 보고서는 키 없이 바로 볼 수 있습니다. AI 초안을
          추가하면 수익성, 반대 논거, 가격 협상 조건과 실사 질문을 작성합니다.
        </p>
        <details open>
          <summary>AI 심사 의견 생성 · 투자심사위원회</summary>
          <p>
            입력한 키로 OpenAI에 문서 간 수치 차이, 업종, 정상화 이익 수치, 재무
            지표, 가정, 인수 시나리오, 주석 주제와 쪽수를 전송합니다.
            회사명·메모·답변·주석 본문은 제외합니다. API 사용료가 발생할 수
            있으며 키는 저장하지 않습니다.
          </p>
          <div className="row imports">
            <input
              aria-label="OpenAI API 키"
              type="password"
              autoComplete="off"
              value={key}
              placeholder="OpenAI API 키"
              onChange={(e) => auth(e.target.value)}
            />
            <button
              className="primary"
              disabled={!key.trim() || busy}
              onClick={ai}
            >
              {busy ? "작성 중…" : "AI 위원회 심사 요청"}
            </button>
          </div>
          {err && <p className="error">{err}</p>}
          {memo.text && memo.version === version && (
            <>
              <p style={{ whiteSpace: "pre-wrap" }}>{memo.text}</p>
              <button
                onClick={() => {
                  patch({ aiNote: memo.text, aiStale: false });
                  set({ text: "", version: "" });
                }}
              >
                초안을 보고서에 반영
              </button>
            </>
          )}
        </details>
        {d.aiNote && (
          <details open={!!d.aiStale}>
            <summary>
              {d.aiStale
                ? "입력이 바뀌어 기존 의견은 출력에서 제외했습니다. 검토 후 반영하세요."
                : "AI 의견 편집 · 모델 저장 시 함께 저장됩니다"}
            </summary>
            <textarea
              rows={8}
              maxLength={6000}
              value={d.aiNote}
              onChange={(e) => patch({ aiNote: e.target.value })}
            />
            {d.aiStale && (
              <button onClick={() => patch({ aiStale: false })}>
                수정 내용 검토 완료
              </button>
            )}
          </details>
        )}
      </section>
      <section className="report">
        <h2>{d.name} · 투자심사보고서</h2>
        <p>
          {d.year}년 기준 · {d.industry} · {d.label} · 단위 억원
        </p>
        <div className="dealbar">
          <Excel d={d} />
          <button
            className="primary"
            onClick={async () => {
              try {
                setPptError(false);
                const { deck } = await import("./slides");
                const file = await deck(d);
                await file.writeFile({
                  fileName: "Larix-" + d.year + "-투자심의.pptx",
                });
              } catch {
                setPptError(true);
              }
            }}
          >
            투자심의 PPT 저장
          </button>
          {pptError && <small role="status">PPT를 만들지 못했습니다. 입력값을 확인한 뒤 다시 저장해 주세요.</small>}
        </div>
        <Panel d={d} />
        <Brief d={d} />
        <Compare d={d} />
        <Decision d={d} />
        <Earnings d={d} />
        {d.aiNote && !d.aiStale && (
          <>
            <h3>AI 기반 심사 의견 · 검증 필요</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{d.aiNote}</p>
          </>
        )}
        <p>검토 단계 · {d.stage}</p>
        {d.memo && <p style={{ whiteSpace: "pre-wrap" }}>{d.memo}</p>}
        <Acquisition d={d} />
        <Diligence d={d} />
        <Peers d={d} models={models} />
        <h3>실적과 추정</h3>
        <p>
          기준 매출 {d.history[0][2]}억, 영업이익 {d.history[1][2]}억에서 5년 차
          매출 {fmt(f.years[4].rev)}억, 영업이익 {fmt(f.years[4].op)}억을
          가정합니다.
        </p>
        {matrix(d, [
          ["매출", f.years.map((y) => y.rev)],
          ["영업이익", f.years.map((y) => y.op)],
          ["순이익", s.map((y) => y.net)],
          ["잉여현금흐름", f.years.map((y) => y.fcf)],
          ["현금", s.map((y) => y.cash)],
        ])}
        <h3>가치평가와 거래 가정</h3>
        <p>
          할인율 {d.rate}%와 영구성장률 {d.g}%를 적용했습니다. 영업가치{" "}
          {fmt(f.ev)}억, 현금 {d.cash}억, 차입금 {d.debt}억으로 추정 지분가치는{" "}
          {fmt(f.equity)}억입니다.
        </p>
        {d.cost && d.exit && (
          <p>
            매입 {d.cost}억 · {d.holding}년 후 회수 {d.exit}억 · 중간 분배 없는
            연환산 수익률{" "}
            {fmt(((+d.exit / +d.cost) ** (1 / +d.holding) - 1) * 100)}%
          </p>
        )}
        <Scenarios print d={d} patch={() => {}} />
        <h3>검토할 위험</h3>
        <p>
          {f.ev > 0
            ? "잔존가치 비중은 영업가치의 " +
              fmt((100 * f.tv) / f.ev) +
              "%입니다."
            : "영업가치가 양수가 아닙니다."}{" "}
          할인율이 1%p 오르면 지분가치는{" "}
          {fmt(forecast({ ...d, rate: String(+d.rate + 1) }).equity)}억입니다.{" "}
          {s.some((y) => y.cash < 0) ? "현금 부족이 예상됩니다. " : ""}
          {s.some((y) => y.fixed < 0)
            ? "기초 유형자산과 감가상각을 확인하세요. "
            : ""}
          {f.years[4].fcf <= 0
            ? "마지막 연도의 현금흐름이 양수가 아니므로 영구성장 가정을 재검토하세요."
            : ""}
        </p>
        <h3>모델 근거</h3>
        <p>
          {d.source || "직접 입력 또는 예시 데이터"} ·{" "}
          {d.plan
            ? "매출 = " + d.plan.sales + " / 비용 = " + d.plan.cost
            : "비율 추정"}{" "}
          · 입력 가정에 따른 추정 결과입니다.
        </p>
        {d.params.map((v, i) =>
          d.plan && i < 2 ? null : (
            <small style={{ display: "block" }} key={i}>
              {fields[i]} (%)　{v.join(" / ")}
            </small>
          ),
        )}
        <Snapshot d={d} print />
        <button className="primary" onClick={() => window.print()}>
          인쇄 · PDF 저장
        </button>
      </section>
    </>
  );
}
