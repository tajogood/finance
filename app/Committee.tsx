"use client";
import { quality } from "./quality.ts";
import { topics } from "./notes.ts";
import { inspect, simulate } from "./deal.ts";
import { forecast, type Model } from "./model.ts";
import { cases, number as n, percent, indicators } from "./analysis.ts";
export const ids = [
  "related",
  "obligation",
  "guarantee",
  "litigation",
  "security",
  "development",
  "loss",
  "going",
];
type Props = { d: Model; patch?: (p: Partial<Model>) => void };
export function Footnotes({ d, patch }: Props) {
  const hits = d.evidence?.notes;
  if (!hits)
    return (
      <p className="unread">
        주석 미분석 · 주석까지 확인하려면 기업 정보에서 DART 연간 사업보고서
        PDF를 새로 불러오세요. API 계정 조회에는 주석 본문이 없습니다.
      </p>
    );
  const has = topics.filter((_, i) => hits.some((h) => h.topic === i)).length;
  return (
    <div className="footnotes">
      <h3>
        주석 원문 탐색 · {has} / {topics.length}개 주제
      </h3>
      <p>
        {d.evidence?.basis} 주석에서 관련 문구를 주제별 최대 3쪽까지
        발췌했습니다. 부인 문구와 회계정책 설명도 포함될 수 있습니다. 표의
        단위와 거래 방향은 원문을 확인하세요.
      </p>
      {topics.map(([title, , question], i) => {
        const rows = hits.filter((h) => h.topic === i),
          id = ids[i];
        if (!rows.length) return null;
        return (
          <details key={id} open={!patch || i === 0}>
            <summary>
              {title}{" "}
              <small>
                {rows.map((h) => "p." + h.page).join(" · ")}{" "}
                {d.answers?.[id]?.trim() ? "기록 있음" : ""}
              </small>
            </summary>
            {rows.slice(0, patch ? 3 : 1).map((h) => (
              <blockquote key={h.page}>
                <b>
                  {d.evidence?.basis === "가상 사례" ? "가상 문서" : "PDF"}{" "}
                  {h.page}쪽
                </b>{" "}
                {h.excerpt}
              </blockquote>
            ))}
            <p>{question}</p>
            {patch ? (
              <textarea
                aria-label={title + " 확인 기록"}
                maxLength={600}
                rows={2}
                placeholder="답변과 후속 확인 사항"
                value={d.answers?.[id] || ""}
                onChange={(e) =>
                  patch({ answers: { ...d.answers, [id]: e.target.value } })
                }
              />
            ) : (
              d.answers?.[id] && <p>확인 기록 · {d.answers[id]}</p>
            )}
          </details>
        );
      })}
      {has < topics.length && (
        <p>
          문구 미검출 ·{" "}
          {topics
            .filter((_, i) => !hits.some((h) => h.topic === i))
            .map((t) => t[0])
            .join(", ")}
          . 해당 위험이 없다는 뜻은 아닙니다.
        </p>
      )}
    </div>
  );
}
export function Brief({ d }: { d: Model }) {
  const f = forecast(d),
    rows = inspect(d),
    risks = rows.filter((r) => r.flag),
    missing = rows.filter((r) => r.flag === null),
    acq = simulate(d),
    stress = simulate(d, true),
    k = indicators(d);
  const normalized = quality(d);
  const lines = [
    [
      "실적",
      d.year +
        "년 매출 " +
        n(+d.history[0][2]) +
        "억" +
        (isFinite(k.growth) ? " (전년 대비 " + percent(k.growth) + ")" : "") +
        " · 영업이익 " +
        n(+d.history[1][2]) +
        "억 · 영업이익률 " +
        percent(k.margin),
    ],
    [
      "지분가치",
      cases(d)
        .map((c) => c.name + " " + (c.f ? n(c.f.equity) + "억" : "계산 제외"))
        .join(" / ") +
        (d.ask
          ? " · 제시가 " +
            n(+d.ask) +
            "억 대비 기준안 차액 " +
            n(f.equity - Number(d.ask)) +
            "억"
          : " · 제시가 미입력"),
    ],
    [
      "평가 가정",
      "할인율 " +
        d.rate +
        "% · 영구성장률 " +
        d.g +
        "%" +
        (f.ev > 0
          ? " · 잔존가치 현재가치가 영업가치의 " +
            percent((f.tv / f.ev) * 100) +
            "입니다."
          : " · 영업가치가 0 이하입니다."),
    ],
    [
      "인수 조건",
      acq
        ? "초기 출자 " +
          n(acq.entry) +
          "억 · 5년 IRR " +
          (acq.irr === null ? "산출 제외" : percent(acq.irr)) +
          (acq.limit === null
            ? ""
            : " · 목표 " +
              d.deal[3] +
              "% 기준 지분가격 상한 " +
              (acq.limit > 0 ? n(acq.limit) + "억" : "양수 불가")) +
          (acq.first
            ? " · " + acq.first + "년부터 추가 출자 필요"
            : " · 추가 출자 없음")
        : "제시가와 초기 출자 규모를 입력·확인하면 인수 수익률을 계산합니다.",
    ],
    ...(stress
      ? [
          [
            "하방 검토",
            "매년 기준 매출보다 " +
              d.deal[4] +
              "% 낮을 때 추가 출자 " +
              n(stress.extra) +
              "억" +
              (stress.exit === null
                ? " · 5년 차 EBITDA가 0 이하라 매각가 산출을 제외합니다."
                : " · 매각 회수액 " + n(stress.exit) + "억"),
          ],
        ]
      : []),
    [
      "이익의 질",
      "조정 영업이익 " +
        n(normalized.op) +
        "억 · 미반영 " +
        normalized.pending +
        "건" +
        (normalized.adjusted === null
          ? " · 상각비 미입력"
          : " · 정상화 EBITDA " + n(normalized.adjusted) + "억") +
        (normalized.equity === null
          ? ""
          : " · 입력 배수 " +
            d.quality.multiple +
            "배 기준 지분가치 " +
            n(normalized.equity) +
            "억"),
    ],
    [
      "실사 우선순위",
      risks.length
        ? risks.map((r) => r.title + " (" + r.detail + ")").join("\n")
        : "현재 수치로 점검 기준을 넘은 항목이 없습니다.",
    ],
    [
      "보완 자료",
      [
        ...missing.map((x) => x.title),
        ...(!d.evidence?.notes ? ["재무제표 주석"] : []),
        ...(!+d.debt ? ["이자부채 0원 확인"] : []),
      ].join(" · ") || "원본 대조 및 가정 검토",
    ],
    [
      "심의 전 질문",
      rows
        .filter((x) => x.flag !== false && !d.answers?.[x.id]?.trim())
        .slice(0, 3)
        .map((x) => x.question)
        .join("\n") || "기록된 답변과 증빙의 일치 여부를 확인하세요.",
    ],
  ];
  function save() {
    const text = [
      d.name + " · 투자심사 요약 (" + d.year + ")",
      ...lines.map(([k, v]) => k + "\n" + v),
      ...k.notes,
      ...(d.evidence?.notes || []).map(
        (x) => topics[x.topic][0] + " p." + x.page + " " + x.excerpt,
      ),
      d.memo,
      d.aiNote && !d.aiStale ? "AI 검토 초안 · 검증 필요\n" + d.aiNote : "",
    ].join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + text], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "Larix-투자심사요약.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  return (
    <div className="brief">
      <h3>심의 요약 · 입력값 기반 자동 작성</h3>
      {lines.map(([k, v]) => (
        <div key={k}>
          <strong>{k}</strong>
          <span>{v}</span>
        </div>
      ))}
      <div>
        <button className="primary" onClick={save}>
          심사 요약 받기
        </button>
        <button onClick={() => window.print()}>전체 보고서 PDF 저장</button>
      </div>
    </div>
  );
}
