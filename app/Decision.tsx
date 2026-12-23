"use client";
import { useMemo } from "react";
import { quality, blankQuality, type Quality } from "./quality.ts";
import { range } from "./distribution.ts";
import { forecast, type Model } from "./model.ts";
import { simulate, inspect } from "./deal.ts";
import { number as n } from "./analysis.ts";
import { workbook } from "./export.ts";
type Props = { d: Model; patch?: (a: Partial<Model>) => void };
const amount = (v: number | null) => (v === null ? "미산출" : n(v) + "억");
export function Excel({ d }: { d: Model }) {
  return (
    <button
      onClick={() => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([new Uint8Array(workbook(d))], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
        );
        a.download =
          d.name.replace(/[^가-힣a-zA-Z0-9_-]/g, "_") +
          "_" +
          d.year +
          "_Larix.xlsx";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      }}
    >
      수식 포함 Excel 저장
    </button>
  );
}
export function Decision({ d, patch }: Props) {
  const t = forecast(d),
    s = simulate(d),
    q = quality(d),
    r = useMemo(() => range(d), [d]);
  const notes = inspect(d).filter((x) => x.flag);
  const diff = +d.ask - t.equity;
  return (
    <div className="decision">
      <div className="line">
        <h2>인수가격 검토</h2>
        {patch && <Excel d={d} />}
      </div>
      {patch && (
        <label>
          지분 100% 제시가 (억원)
          <input
            type="number"
            step="any"
            min="0"
            max="1000000000"
            placeholder="제시가 입력"
            value={d.ask}
            onChange={(e) => {
              const x = e.target.value;
              if (x === "" || (+x >= 0.000001 && +x <= 1e9)) patch({ ask: x });
            }}
          />
        </label>
      )}
      <div className="stats">
        {[
          ["제시가", d.ask ? amount(+d.ask) : "미입력"],
          ["DCF 지분가치", amount(t.equity)],
          ["정상화 배수 평가", amount(q.equity)],
          [
            "목표 IRR 기준 가격 상한",
            s?.limit != null && s.limit <= 0
              ? "양수 불가"
              : amount(s?.limit ?? null),
          ],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
      </div>
      {d.ask && (
        <p>
          <strong>협상 검토</strong>　
          {diff === 0
            ? "기준 DCF와 같습니다."
            : "제시가가 기준 DCF보다 " +
              amount(Math.abs(diff)) +
              (diff > 0 ? " 높습니다." : " 낮습니다.")}{" "}
          {s?.first &&
            s.first +
              "년부터 총 " +
              amount(s.extra) +
              "의 추가 출자가 필요합니다."}{" "}
          {s?.limit != null &&
            s.limit > 0 &&
            +d.ask > s.limit &&
            "대출 규모 고정 시 목표 IRR " +
              d.deal[3] +
              "%에 맞추려면 제시가를 " +
              amount(+d.ask - s.limit) +
              " 낮춰야 합니다."}
        </p>
      )}
      {notes.length > 0 && (
        <p>
          <strong>근거 확인</strong>　{notes.map((x) => x.title).join(" · ")}
        </p>
      )}
      {!+d.debt && (
        <p>
          이자부채가 0으로 입력돼 있습니다. 차입금, 사채 및 리스부채를
          확인하세요.
        </p>
      )}
      {r ? (
        <>
          <h3>DCF 분포 · 2,000회 시뮬레이션</h3>
          {r.below !== null && (
            <p>
              계산된 지분가치가 제시가보다 낮은 경우{" "}
              <strong>{n(r.below)}%</strong>
            </p>
          )}
          <div className="hist" role="img" aria-label="지분가치 분포">
            <div className="bars">
              {r.bins.map((v, i) => (
                <i
                  key={i}
                  title={
                    n(r.low + ((r.high - r.low) * i) / 24) +
                    "억부터 " +
                    v +
                    "회"
                  }
                  style={{ height: (100 * v) / Math.max(...r.bins) + "%" }}
                />
              ))}
            </div>
            {d.ask && +d.ask >= r.low && +d.ask <= r.high && r.high > r.low && (
              <span
                style={{
                  left: (100 * (+d.ask - r.low)) / (r.high - r.low) + "%",
                }}
              >
                제시가
              </span>
            )}
          </div>
          <div className="axis">
            <small>{amount(r.low)}</small>
            <small>{amount(r.high)}</small>
          </div>
          <div className="axis">
            <strong>하위 10% {amount(r.p10)}</strong>
            <strong>중앙값 {amount(r.median)}</strong>
            <strong>상위 10% 경계 {amount(r.p90)}</strong>
          </div>
          <p>
            매출 성장률과 영업이익률에 각각 ±{d.swing}%p 범위의 독립 균등 변동을
            뽑아 5년간 동일하게 적용합니다. 나머지 가정은 고정합니다. 동일한
            난수 순서를 사용한 가정별 분포이며 실제 손실 확률을 의미하지
            않습니다.
          </p>
        </>
      ) : (
        <p>
          {d.plan
            ? "비율 추정 방식에서 분포를 계산합니다."
            : "가치평가에서 시나리오 변동폭을 설정하면 분포를 계산합니다."}
        </p>
      )}
    </div>
  );
}
export function Earnings({ d, patch }: Props) {
  const q = d.quality || blankQuality(),
    k = quality(d);
  const update = (x: Partial<Quality>) => patch?.({ quality: { ...q, ...x } });
  return (
    <div className="earn">
      <h2>이익의 질 · 정상화 EBITDA</h2>
      <p>
        영업이익 {amount(+d.history[1][2])}에서 비경상 비용을 더하고 비경상
        수익을 차감합니다. 영업이익에 이미 반영된 항목만 포함하세요. 감가상각과
        중복 조정하지 마세요.
      </p>
      {patch ? (
        <>
          <div className="fields">
            {[
              ["da", "당기 감가상각비와 무형자산상각비 합계 (억)"],
              ["multiple", "평가 EV/EBITDA (배)"],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={key === "da" ? q.da : q.multiple}
                  placeholder="직접 입력"
                  onChange={(e) => update({ [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <label>
            상각비와 평가 배수의 출처
            <input
              value={q.basis}
              maxLength={250}
              placeholder="공시 페이지, 비교기업 및 산정일 등"
              onChange={(e) => update({ basis: e.target.value })}
            />
          </label>
        </>
      ) : (
        <p>
          상각비 {q.da ? amount(+q.da) : "미입력"} · 평가 배수{" "}
          {q.multiple || "미입력"} · {q.basis || "근거 미입력"}
        </p>
      )}
      {q.items.map((a, i) => {
        const edit = (x: Partial<typeof a>) =>
          update({
            items: q.items.map((v, j) => (i === j ? { ...v, ...x } : v)),
          });
        return patch ? (
          <article key={i}>
            <div className="adjust">
              <input
                aria-label="조정 사유"
                maxLength={80}
                placeholder="조정 사유"
                value={a.title}
                onChange={(e) => edit({ title: e.target.value })}
              />
              <select
                aria-label="구분"
                value={a.gain ? "gain" : "cost"}
                onChange={(e) => edit({ gain: e.target.value === "gain" })}
              >
                <option value="cost">비용 가산</option>
                <option value="gain">수익 차감</option>
              </select>
              <input
                aria-label="조정액"
                placeholder="금액 (억)"
                min="0"
                type="number"
                step="any"
                value={a.amount}
                onChange={(e) => edit({ amount: e.target.value })}
              />
            </div>
            <input
              aria-label="증빙"
              maxLength={250}
              value={a.proof}
              placeholder="증빙과 비경상으로 판단한 이유"
              onChange={(e) => edit({ proof: e.target.value })}
            />
            <div className="axis">
              <label className="row">
                <input
                  type="checkbox"
                  checked={a.verified}
                  onChange={(e) => edit({ verified: e.target.checked })}
                />
                근거 확인
              </label>
              <b>{k.included[i] ? amount(k.impact[i]) : "검토 대기 · 제외"}</b>
              <button
                onClick={() =>
                  update({ items: q.items.filter((_, j) => i !== j) })
                }
              >
                삭제
              </button>
            </div>
          </article>
        ) : (
          <p key={i}>
            {a.title} · {a.gain ? "수익" : "비용"} {a.amount}억 ·{" "}
            {k.included[i] ? "반영" : "제외"} · {a.proof}
          </p>
        );
      })}
      {patch && (
        <button
          disabled={q.items.length >= 12}
          onClick={() =>
            update({
              items: [
                ...q.items,
                {
                  title: "",
                  amount: "",
                  proof: "",
                  verified: false,
                  gain: false,
                },
              ],
            })
          }
        >
          ＋ 조정 항목 추가
        </button>
      )}
      <div className="stats">
        {[
          ["조정 합계", amount(k.delta)],
          ["조정 영업이익", amount(k.op)],
          ["조정 전 EBITDA", amount(k.raw)],
          ["정상화 EBITDA", amount(k.adjusted)],
        ].map(([a, v]) => (
          <div key={a}>
            {a}
            <b>{v}</b>
          </div>
        ))}
      </div>
      <p>
        {k.pending}건 반영 대기 ·{" "}
        {k.equity === null
          ? "상각비와 양수 배수를 입력하고 정상화 EBITDA가 양수이면 평가액을 산출합니다."
          : "지분가치 " +
            amount(k.equity) +
            " = 정상화 EBITDA × " +
            q.multiple +
            "배 + 현금 − 이자부채. 같은 배수에서 조정 효과는 " +
            amount(k.delta * +q.multiple) +
            "입니다."}{" "}
        DCF와 인수 후 추정은 별도입니다.
      </p>
      {patch &&
        !d.plan &&
        +d.history[0][2] > 0 &&
        k.op <= +d.history[0][2] &&
        k.op >= -10 * +d.history[0][2] && (
          <button
            onClick={() => {
              if (
                confirm("5개년 영업이익률을 모두 조정 영업이익률로 교체할까요?")
              )
                patch({
                  params: d.params.map((v, i) =>
                    i === 1
                      ? Array(5).fill(
                          ((100 * k.op) / +d.history[0][2]).toFixed(4),
                        )
                      : v,
                  ),
                });
            }}
          >
            조정 영업이익률 {n((100 * k.op) / +d.history[0][2])}%를 5년 추정에
            적용
          </button>
        )}
    </div>
  );
}
