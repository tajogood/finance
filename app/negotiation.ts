import { type Model, forecast } from "./model.ts";
import { simulate, inspect } from "./deal.ts";
import { number as n, percent, hurdle } from "./analysis.ts";
import { quality } from "./quality.ts";
import { reconcile } from "./reconcile.ts";
export function capacity(d: Model) {
  const rate = +d.deal[1] / 100;
  let cash = 0,
    service = 0,
    cap = Infinity;
  for (const [i, y] of forecast(d).years.entries()) {
    cash += y.fcf;
    service += 0.2 + ((5 - i) / 5) * rate;
    cap = Math.min(cap, cash / service);
  }
  return cap < 0 ? null : Math.floor(cap * 100) / 100;
}
export function proposals(d: Model) {
  const cap = capacity(d),
    s = simulate(d),
    price = s?.limit;
  const alt = (ask: string, loan: string) => ({
    ...d,
    ask,
    deal: [loan, ...d.deal.slice(1)],
  });
  const target =
    price != null && price > 0
      ? alt(String(Math.floor(price * 100) / 100), d.deal[0])
      : null;
  const safer =
    cap === null ? null : alt(d.ask, String(Math.min(+d.deal[0], cap)));
  return [d, target, safer].map((m, i) => ({
    title: ["현재 조건", "목표 IRR 가격", "추가 출자 억제"][i],
    m,
    base: m ? simulate(m) : null,
    stress: m ? simulate(m, true) : null,
  }));
}
export const queries = [
  "얼마까지 제시할까?",
  "대출은 얼마까지 가능해?",
  "추가 자금이 언제 필요해?",
  "매출이 떨어지면?",
  "필요한 성장률은?",
  "영업이익의 질은?",
  "어떤 숫자를 확인할까?",
  "문서마다 다른 숫자는?",
];
export function explain(d: Model, query: string) {
  const q = query.replaceAll(" ", ""),
    a = simulate(d),
    s = simulate(d, true),
    c = capacity(d),
    k = quality(d),
    f = forecast(d);
  const res = (body: string, tab: number, label: string) => ({
    body,
    tab,
    label,
  });
  const un = "제시가와 인수 조건을 확인하세요. 초기 출자가 양수여야 합니다.";
  if (/문서|불일치|다른숫자/.test(q)) {
    const rows = reconcile(d);
    return res(
      rows.length
        ? rows
            .map(
              (r) =>
                r.doc.name +
                " · " +
                (r.reason ||
                  (!r.rows.length
                    ? "대조 불가"
                    : r.diffs.length
                      ? r.diffs
                          .map(
                            (x) => x.account + " 차이 " + n(x.delta, 4) + "억",
                          )
                          .join(", ")
                      : "공통 항목 일치")),
            )
            .join("\n")
        : "비교할 PDF 또는 엑셀을 먼저 추가하세요.",
      5,
      "문서 대조",
    );
  }
  if (/떨어|감소|하락|하방|스트레스/.test(q))
    return res(
      s
        ? "매년 기준 매출보다 " +
            d.deal[4] +
            "% 낮으면 총 추가 출자는 " +
            n(s.extra) +
            "억입니다. " +
            (s.exit == null
              ? "5년 차 EBITDA가 0 이하라 매각가를 산출하지 않았습니다."
              : "회수액은 " + n(s.exit) + "억입니다.")
        : un,
      4,
      "하방 상환표",
    );
  if (/성장/.test(q)) {
    const h = hurdle(d);
    return res(
      h == null
        ? "비율 모델과 제시가를 확인하세요. 설정 범위 내 단일 해가 필요합니다."
        : "나머지 가정을 고정하면 제시가와 DCF가 같아지려면 향후 5년 연평균 " +
            percent(h) +
            " 매출 성장이 필요합니다.",
      3,
      "역산 가정",
    );
  }
  if (/대출|차입|빌리/.test(q))
    return res(
      c === null
        ? "무차입이어도 잉여현금이 부족한 시점이 있습니다."
        : "기준 추정에서 추가 출자 없이 갚을 수 있는 원금은 최대 " +
            n(c) +
            "억입니다. 금리 " +
            d.deal[1] +
            "%, 5년 원금 균등상환과 잉여현금 이월을 가정합니다. 금융기관 승인 한도와는 다릅니다.",
      4,
      "상환 일정",
    );
  if (/추가|언제|자금/.test(q))
    return res(
      a
        ? a.first
          ? a.first +
            "년부터 " +
            a.rows
              .filter((x) => x.gap > 1e-8)
              .map((x) => x.year + "년 " + n(x.gap) + "억")
              .join(", ") +
            "을 추가 출자해야 합니다."
          : "기준안은 5년 내 추가 출자가 없습니다."
        : un,
      4,
      "연도별 현금",
    );
  if (/이익|정상화|ebitda/i.test(q))
    return res(
      "조정 영업이익은 " +
        n(k.op) +
        "억입니다. 확인한 조정 합계 " +
        n(k.delta) +
        "억, 검토 대기 " +
        k.pending +
        "건입니다. " +
        (k.adjusted == null
          ? "상각비 확인이 필요합니다."
          : "정상화 EBITDA는 " + n(k.adjusted) + "억입니다."),
      5,
      "조정 근거",
    );
  if (/확인|위험|리스크|실사/.test(q))
    return res(
      inspect(d)
        .filter((x) => x.flag !== false)
        .map((x) => x.title + " · " + x.detail + " · " + x.source)
        .join("\n") || "현재 점검 기준을 넘은 항목은 없습니다.",
      5,
      "실사 질문",
    );
  if (/얼마|제시|가격|가치|인수|irr/i.test(q))
    return res(
      "기준 DCF 지분가치는 " +
        n(f.equity) +
        "억입니다. " +
        (a?.limit != null
          ? "대출액 고정 시 목표 IRR " +
            d.deal[3] +
            "% 기준 " +
            (a.limit > 0
              ? "상한은 " + n(a.limit) + "억입니다."
              : "양수 가격을 산출할 수 없습니다.")
          : un),
      4,
      "가격과 차입",
    );
  return res(
    "아래 질문에서 주제를 선택하세요. 현재 모델의 가격·차입·성장·실사 항목을 키워드로 찾습니다.",
    0,
    "입력 확인",
  );
}
