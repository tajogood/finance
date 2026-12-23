import type { Model } from "./model.ts";
import { forecast } from "./model.ts";
import { number as n, percent, cases, indicators } from "./analysis.ts";
import { inspect, simulate } from "./deal.ts";
import { quality } from "./quality.ts";
import { topics } from "./notes.ts";
export async function deck(d: Model) {
  const Pptx = (await import("pptxgenjs")).default;
  const p = new Pptx();
  p.layout = "LAYOUT_WIDE";
  p.author = "Larix Finance";
  p.title = d.name + " 투자심의";
  const f = forecast(d),
    v = indicators(d),
    q = quality(d),
    s = simulate(d),
    down = simulate(d, true),
    risk = inspect(d);
  const money = (v: number | null | undefined) =>
    v == null ? "미산출" : n(v) + "억";
  let page = 0;
  function slide(
    title: string,
    sub: string,
    rows: [string, string][],
    foot: string,
  ) {
    const a = p.addSlide();
    page++;
    a.background = { color: "F6F8FD" };
    function text(
      value: string,
      x: number,
      y: number,
      w: number,
      h: number,
      fontSize: number,
      color: string,
      bold = false,
    ) {
      a.addText(value, {
        x,
        y,
        w,
        h,
        fontFace: "Malgun Gothic",
        fontSize,
        bold,
        color,
        margin: 0,
        fit: "shrink",
        valign: "middle",
        breakLine: false,
      });
    }
    text(
      "LARIX  /  INVESTMENT REVIEW      " +
        d.year +
        "     •     " +
        d.name.slice(0, 30),
      0.7,
      0.3,
      11,
      0.32,
      12,
      "2355C5",
      true,
    );
    text(String(page).padStart(2, "0"), 12, 0.3, 1, 0.32, 13, "2355C5", true);
    text(title, 0.7, 0.84, 12, 0.65, 29, "102B51", true);
    text(sub, 0.7, 1.58, 12, 0.48, 15, "475F80");
    const step = 4.5 / Math.max(rows.length, 4);
    rows.forEach(([label, body], i) => {
      const y = 2.26 + i * step;
      a.addShape(p.ShapeType.rect, {
        x: 0.68,
        y,
        w: 11.96,
        h: step - 0.07,
        fill: { color: i % 2 ? "EBF0FB" : "FFFFFF" },
        line: { transparency: 100 },
      });
      text(label, 0.91, y, 2.6, step - 0.07, 15, "1B4DAF", true);
      text(
        body,
        3.64,
        y,
        8.72,
        step - 0.07,
        body.length > 90 ? 12 : 16,
        "17324F",
      );
    });
    text(foot, 0.7, 6.94, 12, 0.33, 11, "475F80");
  }
  slide(
    "투자 심의 요약",
    d.label + " · " + d.industry + " · " + d.stage,
    [
      [
        "기준 매출",
        money(+d.history[0][2]) + "   /   전년 대비 " + percent(v.growth),
      ],
      [
        "DCF 지분가치",
        money(f.equity) + "   /   제시가 " + (d.ask ? money(+d.ask) : "미입력"),
      ],
      [
        "우선 점검",
        risk
          .filter((x) => x.flag)
          .map((x) => x.title)
          .join(", ") || "수치 기준 초과 없음",
      ],
      [
        "확인 필요",
        risk
          .filter((x) => x.flag === null)
          .map((x) => x.title)
          .join(", ") || "공시 및 가정 재검토",
      ],
    ],
    d.source || "직접 입력 · 내부 검토용",
  );
  slide(
    "3개년 실적",
    "매출액과 영업이익 추이 · 억원",
    d.history[0].map((x, i) => [
      String(d.year - 2 + i),
      "매출 " +
        (x ? money(+x) : "미입력") +
        "   /   영업이익 " +
        (d.history[1][i] ? money(+d.history[1][i]) : "미입력"),
    ]),
    "원본과 사용자가 수정한 입력값의 차이를 확인하세요.",
  );
  slide(
    "이익의 질",
    "증빙 확인을 표시한 비경상 항목만 반영",
    [
      ["조정 영업이익", money(q.op) + "   /   조정 합계 " + money(q.delta)],
      ["정상화 EBITDA", money(q.adjusted)],
      [
        "배수 평가",
        money(q.equity) + "   /   " + (d.quality?.multiple || "미입력") + "배",
      ],
      [
        "검토 대기",
        q.pending +
          "건 · " +
          (d.quality?.basis || "상각비와 배수 출처 확인 필요").slice(0, 100),
      ],
    ],
    "평가 배수는 입력 가정이며 실제 거래 배수와 다를 수 있습니다.",
  );
  slide(
    "5개년 현금흐름 추정",
    "매출 · 영업이익 · 잉여현금흐름",
    f.years.map((y, i) => [
      String(d.year + i + 1) + "E",
      "매출 " +
        money(y.rev) +
        "     영업이익 " +
        money(y.op) +
        "     FCF " +
        money(y.fcf),
    ]),
    "단위 억원 · 추정 실적",
  );
  slide(
    "시나리오별 지분가치",
    "할인율 " +
      d.rate +
      "% · 영구 성장률 " +
      d.g +
      "% · 변동폭 ±" +
      (d.swing || "0") +
      "%p",
    cases(d).map((c) => [c.name, money(c.f?.equity)]),
    d.plan ? "할인율 변동 가정" : "영업이익률 및 매출 성장률 동시 변동 가정",
  );
  slide(
    "인수금융과 회수",
    "지분 100% 인수 · 5년 후 매각",
    [
      ["초기 출자", money(s?.entry)],
      [
        "목표 IRR 기준 가격",
        s?.limit != null && s.limit <= 0 ? "양수 불가" : money(s?.limit),
      ],
      [
        "기준 / 하방 추가 출자",
        money(s?.extra) + "   /   " + money(down?.extra),
      ],
      ["기준 IRR", s?.irr != null ? percent(s.irr) : "미산출"],
    ],
    "기존 부채 상환 및 현금 전액 사용 가정 · 제시가 누락 등으로 산출이 제한될 수 있습니다.",
  );
  slide(
    "재무 포렌식",
    "자료 부족과 기준 초과를 구분합니다.",
    risk
      .slice(0, 6)
      .map((x) => [
        x.title,
        (x.flag ? "점검" : x.flag === null ? "미확인" : "기준 내") +
          " · " +
          x.detail,
      ]),
    "정량적 선별 결과이며 부정 여부를 판단하지 않습니다.",
  );
  const hits = d.evidence?.notes || [];
  slide(
    "실사 질문과 근거",
    "증빙 수령 후 답변을 다시 검토하세요.",
    [
      ...risk
        .filter((x) => x.flag !== false)
        .slice(0, 3)
        .map((x) => [x.title, x.question] as [string, string]),
      ...topics.flatMap(([label, , ask], i) => {
        const h = hits.find((x) => x.topic === i);
        return h ? [[label + " p." + h.page, ask] as [string, string]] : [];
      }),
      [
        "공통 확인",
        "차입금과 리스, 우발채무 및 일회성 거래 명세를 확인해 주세요.",
      ] as [string, string],
    ].slice(0, 5),
    "주석 쪽수는 PDF 기준 · 정량 검증과 추가 실사 필요",
  );
  if (d.aiNote && !d.aiStale) {
    const chunks = d.aiNote.match(/[\s\S]{1,100}/g) || [];
    for (let i = 0; i < chunks.length; i += 5)
      slide(
        "AI 심사 의견 · 검증 필요",
        "사용자 반영 초안",
        chunks.slice(i, i + 5).map((x, j) => [String(i + j + 1), x]),
        "중요 수치와 판단 근거는 원문 대조 필요",
      );
  }
  return p;
}
