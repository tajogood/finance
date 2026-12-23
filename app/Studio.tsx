"use client";
import { useState } from "react";
import { capacity, proposals, queries, explain } from "./negotiation";
import { type Model, forecast } from "./model";
import { number as n, percent } from "./analysis";
export function Ask({ d, go }: { d: Model; go: (i: number) => void }) {
  const [q, Q] = useState(""),
    [asked, A] = useState(queries[0]);
  const answer = explain(d, asked);
  return (
    <section className="quick">
      <h2>내 모델에 질문하기</h2>
      <p>
        현재 입력값에서 계산 근거를 찾습니다. 외부 전송 없는 키워드 검색입니다.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) A(q);
        }}
      >
        <input
          value={q}
          maxLength={120}
          onChange={(e) => Q(e.target.value)}
          aria-label="모델 질문"
          placeholder="예시 · 언제 추가 자금이 필요해?"
        />
        <button className="primary">찾기</button>
      </form>
      <div className="questions">
        {queries.map((x) => (
          <button
            key={x}
            onClick={() => {
              A(x);
              Q(x);
            }}
          >
            {x}
          </button>
        ))}
      </div>
      <article aria-live="polite">
        <strong>{asked}</strong>
        <p>{answer.body}</p>
        <button onClick={() => go(answer.tab)}>{answer.label} 보기</button>
      </article>
    </section>
  );
}
export function Studio({
  d,
  patch,
}: {
  d: Model;
  patch: (c: Partial<Model>) => void;
}) {
  const base = Math.max(1, +d.ask || forecast(d).equity, 1);
  const [draft, set] = useState({
    ...d,
    ask: d.ask || String(+base.toFixed(2)),
  });
  const [max] = useState(Math.max(10, base * 2, +d.deal[0] * 2));
  const cap = capacity(draft),
    rows = proposals(draft);
  const [saved, S] = useState(false);
  const fields = [
    ["지분 제시가 (억)", max],
    ["대출 원금 (억)", max],
    ["금리 (%)", 20],
    ["매각 배수", 30],
    ["목표 IRR (%)", 60],
    ["매출 하락폭 (%)", 100],
  ] as const;
  return (
    <section className="studio">
      <h2>인수 협상 테이블</h2>
      <p>
        세 조건을 같은 영업 추정으로 비교합니다. 적용 전까지 원본은 유지됩니다.
        화면을 나가면 미적용 조건은 사라집니다.
      </p>
      <div className="fields">
        {fields.map(([label, limit], i) => {
          const v = i ? draft.deal[i - 1] : draft.ask;
          const change = (x: string) => {
            S(false);
            set(
              i
                ? {
                    ...draft,
                    deal: draft.deal.map((a, j) => (j === i - 1 ? x : a)),
                  }
                : { ...draft, ask: x },
            );
          };
          return (
            <label key={label}>
              {label}
              <div className="row">
                <input
                  type="range"
                  min={0}
                  max={Math.max(limit, +v)}
                  step={0.1}
                  value={v || 0}
                  onChange={(e) => change(e.target.value)}
                />
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={v}
                  onChange={(e) => change(e.target.value)}
                />
              </div>
            </label>
          );
        })}
      </div>
      <p>
        {cap == null
          ? "무차입 시에도 기준 현금흐름이 부족합니다."
          : "추가 출자 없이 상환 가능한 원금 상한 " +
            n(cap) +
            "억 · 5년 원금 균등상환 기준"}
      </p>
      <div className="offers">
        {rows.map(({ title, m, base: a, stress: s }, i) => (
          <article key={title}>
            <strong>{title}</strong>
            {m && a ? (
              <>
                <h3>{n(+m.ask)}억</h3>
                {[
                  ["대출", n(+m.deal[0]) + "억"],
                  ["초기 출자", n(a.entry) + "억"],
                  ["기준 IRR", a.irr == null ? "미산출" : percent(a.irr)],
                  ["추가 출자", n(a.extra) + "억"],
                  ["하방 추가 출자", s ? n(s.extra) + "억" : "–"],
                ].map(([x, y]) => (
                  <div className="axis" key={x}>
                    <small>{x}</small>
                    <b>{y}</b>
                  </div>
                ))}
                <button
                  onClick={() => {
                    patch({ ask: m.ask, deal: [...m.deal] });
                    set(m);
                    S(true);
                  }}
                >
                  이 조건 적용
                </button>
              </>
            ) : (
              <p>
                {i === 0
                  ? "제시가, 금리 및 초기 출자액을 확인하세요."
                  : "이 가정에서는 조건을 충족하는 안이 없습니다."}
              </p>
            )}
          </article>
        ))}
      </div>
      {saved && (
        <p role="status">
          현재 모델에 적용했습니다. 보관하려면 모델을 저장하세요.
        </p>
      )}
      <p>
        목표 가격은 같은 대출액을 유지하며 0.01억 단위로 내림합니다. 추가 출자
        억제안은 제시가를 유지하고 대출을 줄여 초기 출자를 늘립니다. 세부 산식은
        아래 상환표에서 확인하세요.
      </p>
    </section>
  );
}
