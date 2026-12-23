"use client";
import { Footnotes } from "./Committee";
import { topics } from "./notes.ts";
import { useState } from "react";
import { inspect, simulate } from "./deal.ts";
import { initial, valid, type Model } from "./model.ts";
import { number as n, indicators } from "./analysis.ts";
type P = { d: Model; patch?: (p: Partial<Model>) => void };
const show = (x: number | null, s = "") =>
  x === null ? "산출 제외" : n(x) + s;
export function Diligence({ d, patch }: P) {
  const list = inspect(d),
    flagged = list.filter((x) => x.flag),
    missing = list.filter((x) => x.flag === null);
  const [all, set] = useState(false);
  const open = list.filter((x) => x.flag !== false || d.answers?.[x.id]);
  function download() {
    const text = [
      d.name + " · " + d.year + "년 자료 요청서",
      ...list
        .filter((x) => x.flag !== false)
        .map((x, i) => i + 1 + ". " + x.question),
      ...topics
        .filter((_, i) => d.evidence?.notes?.some((h) => h.topic === i))
        .map(([title, , q]) => title + " · " + q),
    ].join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", text], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "Larix-실사자료요청서.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <div className="audit">
      <h3>
        재무제표 포렌식 · {d.year}년 {d.evidence?.basis}
      </h3>
      <div className="stats">
        {[
          ["우선 점검", flagged.length],
          ["자료 부족", missing.length],
          ["기준 내", 7 - flagged.length - missing.length],
          ["답변 기록", list.filter((x) => d.answers?.[x.id]?.trim()).length],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{v}건</b>
          </div>
        ))}
      </div>
      <p>
        내부 선별 기준이며 부정 여부를 판정하지 않습니다. 매출과 영업이익은 현재
        입력값, 나머지는 불러온 원본 기준입니다.
      </p>
      {patch && (
        <div className="row">
          <button onClick={() => set(!all)}>
            {all ? "요청 항목만" : "전체 7개 보기"}
          </button>
          <button
            className="primary"
            disabled={
              !flagged.length && !missing.length && !d.evidence?.notes?.length
            }
            onClick={download}
          >
            자료 요청서 받기
          </button>
        </div>
      )}
      <Footnotes d={d} patch={patch} />
      {(all || !patch ? list : open).map((x) => (
        <article key={x.id}>
          <strong>
            <span
              className={x.flag ? "risk" : x.flag === null ? "lack" : "pass"}
            >
              {x.flag ? "점검" : x.flag === null ? "자료 부족" : "기준 내"}
            </span>
            {x.title}
          </strong>
          <p>{x.detail}</p>
          <small>{x.source}</small>
          {(patch || x.flag !== false) && <p>{x.question}</p>}
          {patch ? (
            <textarea
              rows={2}
              aria-label={x.title + " 답변"}
              maxLength={600}
              placeholder="경영진 답변 또는 확인 기록"
              value={d.answers?.[x.id] || ""}
              onChange={(e) =>
                patch({ answers: { ...d.answers, [x.id]: e.target.value } })
              }
            />
          ) : (
            d.answers?.[x.id] && <p>확인 기록 · {d.answers[x.id]}</p>
          )}
        </article>
      ))}
    </div>
  );
}
export function Acquisition({ d, patch }: P) {
  const vals = d.deal ?? initial().deal;
  const base = simulate(d),
    stress = simulate(d, true);
  const [down, toggle] = useState(false);
  const a = down ? stress : base;
  if (!patch && !d.ask) return null;
  return (
    <div className="audit">
      <h3>인수금융 · 5년 보유 후 매각</h3>
      {d.evidence &&
        (!+d.debt || inspect(d).find((x) => x.id === "borrow")?.flag) && (
          <p className="dealnote">
            기존 이자부채가 0이거나 확인된 차입금보다 적습니다. 기업 정보에서
            실제 상환할 부채를 확인한 뒤 해석하세요.
          </p>
        )}
      {patch ? (
        <>
          <p>
            지분 100%를 인수하고 기존 이자부채를 상환하는 가정입니다. 제시가는
            가치평가 화면과 연동됩니다.
          </p>
          <div className="fields">
            {[
              "제시 지분가치 (억원)",
              "인수 대출 (억원)",
              "연 대출금리 (%)",
              "매각 EV/EBITDA (배)",
              "목표 IRR (%)",
              "매출 하락폭 (%)",
            ].map((l, i) => (
              <label key={l}>
                {l}
                <input
                  type="number"
                  min="0"
                  max={[1e9, 1e9, 100, 100, 200, 100][i]}
                  step="any"
                  value={i ? vals[i - 1] : d.ask}
                  onChange={(e) =>
                    patch(
                      i
                        ? {
                            deal: vals.map((v, j) =>
                              j === i - 1 ? e.target.value : v,
                            ),
                          }
                        : { ask: e.target.value },
                    )
                  }
                />
              </label>
            ))}
          </div>
        </>
      ) : (
        <p>
          제시가 {d.ask}억 · 인수 대출 {vals[0]}억 · 금리 {vals[1]}% · 매각{" "}
          {vals[2]}배 · 목표 IRR {vals[3]}%
        </p>
      )}
      {base && stress && a ? (
        <>
          <div className="stats">
            {[
              ["초기 출자", n(base.entry) + "억"],
              ["기준 IRR", show(base.irr, "%")],
              [
                "목표 상한",
                base.limit !== null && base.limit <= 0
                  ? "양수 불가"
                  : show(base.limit, "억"),
              ],
              ["추가 출자", n(base.extra) + "억"],
            ].map(([k, v]) => (
              <div key={k}>
                {k}
                <b>{v}</b>
              </div>
            ))}
          </div>
          <p className="dealnote">
            {base.limit === null
              ? "5년 차 EBITDA가 0 이하라 매각가 산출을 보류합니다."
              : "목표 수익률 기준 제시가는 상한보다 " +
                n(Math.abs(+d.ask - base.limit)) +
                "억 " +
                (+d.ask > base.limit ? "높습니다." : "낮거나 같습니다.")}{" "}
            {base.first
              ? base.first + "년에 첫 추가 출자가 필요합니다."
              : "기준안에서는 추가 출자가 없습니다."}
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "시나리오",
                    "회수액(억)",
                    "IRR",
                    "투자배수",
                    "추가출자(억)",
                    "첫 부족",
                  ].map((l) => (
                    <th key={l}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[base, stress].map((b, i) => (
                  <tr key={i}>
                    <td>{i ? "매출 −" + vals[4] + "%" : "기준"}</td>
                    <td>{show(b.exit)}</td>
                    <td>{show(b.irr, "%")}</td>
                    <td>{show(b.moic, "배")}</td>
                    <td>{n(b.extra)}</td>
                    <td>{b.first || "없음"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {patch && (
            <div className="row">
              {["기준 상환표", "매출 하락 상환표"].map((k, i) => (
                <button
                  key={k}
                  className={down === !!i ? "primary" : ""}
                  onClick={() => toggle(!!i)}
                >
                  {k}
                </button>
              ))}
            </div>
          )}
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "연도",
                    "FCF",
                    "이자",
                    "원금",
                    "DSCR",
                    "추가출자",
                    "기말현금",
                  ].map((l) => (
                    <th key={l}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.rows.map((r) => (
                  <tr key={r.year}>
                    <td>{r.year}</td>
                    <td>{n(r.fcf)}</td>
                    <td>{n(r.interest)}</td>
                    <td>{n(r.principal)}</td>
                    <td
                      className={
                        r.cover !== null && r.cover < 1 ? "danger" : ""
                      }
                    >
                      {r.cover === null ? "–" : show(r.cover, "배")}
                    </td>
                    <td>{n(r.gap)}</td>
                    <td>{n(r.cash)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            단위 억원 · 초기 출자 = 제시가 + 기존 이자부채 − 보유현금 전액 −
            인수 대출. 매년 동일 원금, 기초 잔액 이자. DSCR은 잉여현금흐름 ÷
            원리금. 현금은 유보하고 부족분은 연말 추가 출자합니다. 회수액은 5년
            차 EBITDA × 매각 배수 + 유보 현금입니다. 상한은 대출액 고정 시 목표
            IRR로 할인한 회수액에서 추가 출자 현재가치를 차감해 역산합니다.
            비용·투자·운전자본 계획 고정 후 매년 기준 매출에서 {vals[4]}% 감소한
            경우를 비교합니다. 이자 절세, 거래비용, 매각세금, 배당 제한은
            제외합니다.
          </small>
        </>
      ) : (
        <p className="dealnote">
          {!+d.ask
            ? "제시 지분가치를 입력하세요."
            : !valid(d)
              ? "기업 정보와 인수 조건의 입력 범위를 확인하세요."
              : "초기 출자가 0 이하입니다. 보유현금과 차입 규모를 확인하세요."}
        </p>
      )}
    </div>
  );
}
export function Peers({ d, models }: { d: Model; models: Model[] }) {
  if (d.industry === "일반 기업" || d.industry === "기타")
    return (
      <p>
        기업 정보에서 구체적인 업종을 선택하면 같은 업종·연도의 저장 기업을
        비교합니다.
      </p>
    );
  const seen = new Set([d.name.trim()]);
  const peers = models
    .filter((m) => {
      if (
        !valid(m) ||
        m.year !== d.year ||
        m.industry !== d.industry ||
        m.evidence?.basis !== d.evidence?.basis ||
        seen.has(m.name.trim())
      )
        return false;
      seen.add(m.name.trim());
      return true;
    })
    .sort(
      (a, b) =>
        Math.abs(+a.history[0][2] - +d.history[0][2]) -
        Math.abs(+b.history[0][2] - +d.history[0][2]),
    )
    .slice(0, 5);
  return (
    <>
      <h3>비교 기업 · {d.industry}</h3>
      <p>
        내 모델에서 같은 연도·업종·재무제표 구분으로 매출 규모가 가까운 최대
        5개사를 찾습니다. {peers.length ? "" : "아직 일치하는 기업이 없습니다."}
      </p>
      {!!peers.length && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>기업</th>
                <th>매출(억)</th>
                <th>성장률(%)</th>
                <th>영업이익률(%)</th>
                <th>부채비율(%)</th>
              </tr>
            </thead>
            <tbody>
              {[d, ...peers].map((m) => {
                const v = indicators(m);
                return (
                  <tr key={m.name}>
                    <td>{m.name}</td>
                    <td>{n(+m.history[0][2])}</td>
                    <td>{n(v.growth)}</td>
                    <td>{n(v.margin)}</td>
                    <td>{n(v.leverage)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
