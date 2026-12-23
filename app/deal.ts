import { forecast, initial, valid, type Model } from "./model.ts";
import { keys, valueAt } from "./evidence.ts";
import { number as n } from "./analysis.ts";

export function inspect(d: Model) {
  const e = d.evidence;
  const rows: {
    id: string;
    title: string;
    flag: boolean | null;
    detail: string;
    question: string;
    source: string;
  }[] = [];
  const val = (k: number, j = 2) =>
    Number((k < 2 ? d.history[k][j] : valueAt(e, k, j)) || NaN);
  function add(
    id: string,
    title: string,
    items: number[],
    metric: number,
    flag: boolean,
    detail: string,
    question: string,
  ) {
    const source = items
      .map((i) => {
        const f = e?.facts.find((f) => f.name === keys[i]);
        return (
          keys[i] +
          (i < 2 && (!f || d.history[i].some((x, j) => x !== f.values[j]))
            ? " · 입력"
            : !f
              ? " · 미확인"
              : f.page
                ? " p." + f.page
                : e?.basis === "가상 사례"
                  ? " · 가상 자료"
                  : " · DART")
        );
      })
      .join(" / ");
    const ok = Number.isFinite(metric);
    rows.push({
      id,
      title,
      flag: ok ? flag : null,
      detail: ok ? detail : "자료 부족 또는 비율 산출 불가",
      question,
      source,
    });
  }
  const growth = (k: number) =>
    val(k, 1) > 0 ? 100 * (val(k) / val(k, 1) - 1) : NaN;
  const r = isFinite(growth(18))
    ? 18
    : isFinite(growth(19))
      ? 19
      : isFinite(val(18))
        ? 18
        : 19;
  const diff = growth(r) - growth(0);
  add(
    "ar",
    keys[r] + " 증가",
    [r, 0],
    diff,
    diff > 15,
    "전년 대비 채권 " +
      n(growth(r)) +
      "% · 매출 " +
      n(growth(0)) +
      "% · 격차 " +
      n(diff) +
      "%p (15%p 초과 시 점검)",
    "거래처별 채권 연령표와 결산 후 실제 입금 내역, 기타채권 구분표를 요청합니다.",
  );
  const days = (j: number) =>
    val(13, j) > 0 ? (365 * val(17, j)) / val(13, j) : NaN;
  add(
    "stock",
    "기말 재고 부담",
    [17, 13],
    days(2) - days(1),
    days(2) - days(1) > 20,
    "기말 재고 ÷ 연 매출원가 × 365일 · " +
      n(days(1)) +
      "일 → " +
      n(days(2)) +
      "일 (20일 초과 증가 시 점검)",
    "재고 수불부와 장기 체화 재고 목록, 평가충당금 산정표를 요청합니다.",
  );
  const sum = (k: number) => val(k) + val(k, 1) + val(k, 0);
  add(
    "quality",
    "3년 누적 이익의 현금 전환",
    [9, 10],
    sum(9) + sum(10),
    sum(9) > 0 && sum(10) < sum(9) * 0.7,
    "순이익 " +
      n(sum(9)) +
      "억 · 영업현금흐름 " +
      n(sum(10)) +
      "억 (누적 흑자 중 현금 전환 70% 미만 점검)",
    "최근 3년 순이익과 영업현금흐름 차이를 운전자본 및 비현금 항목별로 설명해 주세요.",
  );
  add(
    "cash",
    "흑자와 현금 유출",
    [9, 10],
    val(9) + val(10),
    val(9) > 0 && val(10) < 0,
    "당기순이익 " +
      n(val(9)) +
      "억 · 영업현금흐름 " +
      n(val(10)) +
      "억 (흑자 중 순유출 점검)",
    "영업현금 유출의 일시적 요인과 향후 12개월 월별 현금 계획을 요청합니다.",
  );
  add(
    "liquid",
    "단기 지급 여력",
    [7, 8],
    val(7) - val(8),
    val(7) < val(8),
    "유동자산 − 유동부채 " + n(val(7) - val(8)) + "억 (음수 점검)",
    "1년 내 만기별 상환 일정과 사용 가능한 미인출 한도를 확인해 주세요.",
  );
  const margin = (j: number) =>
    val(0, j) > 0 ? (100 * val(1, j)) / val(0, j) : NaN;
  add(
    "margin",
    "영업이익률 변동",
    [0, 1],
    margin(2) - margin(1),
    Math.abs(margin(2) - margin(1)) >= 3,
    n(margin(1)) + "% → " + n(margin(2)) + "% (3%p 이상 변동 점검)",
    "일회성 비용과 수익을 제외한 정상 영업이익 산정표를 요청합니다.",
  );
  add(
    "borrow",
    "차입금 입력 대조",
    [15, 16],
    isFinite(val(15)) || isFinite(val(16)) ? +d.debt : NaN,
    (val(15) || 0) + (val(16) || 0) > +d.debt + 0.01,
    "확인된 단기·장기 차입금 합계 " +
      n((val(15) || 0) + (val(16) || 0)) +
      "억 · 입력 부채 " +
      n(+d.debt) +
      "억 (입력 부족 점검)",
    "금융기관별 차입금, 사채, 리스 및 담보 목록을 확인해 이자발생부채를 수정해 주세요.",
  );
  return rows.sort(
    (a, b) =>
      Number(b.flag === true) - Number(a.flag === true) ||
      Number(b.flag === null) - Number(a.flag === null),
  );
}

export function simulate(d: Model, stress = false) {
  if (!valid(d) || !(+d.ask > 0)) return null;
  const [loan, rate, multiple, target, shock] = (d.deal ?? initial().deal).map(
    Number,
  );
  const entry = +d.ask + +d.debt - +d.cash - loan;
  if (!(entry > 0)) return null;
  let cash = 0,
    extra = 0,
    pvExtra = 0;
  const rows = forecast(d).years.map((y, i) => {
    const loss = stress ? (y.rev * shock) / 100 : 0;
    // Stress holds the original cost, reinvestment and working capital schedules fixed.
    const fcf =
      y.fcf -
      loss +
      y.taxes -
      (Math.max(0, y.op - loss) * +d.params[2][i]) / 100;
    const interest = (((loan * (5 - i)) / 5) * rate) / 100,
      principal = loan / 5,
      service = interest + principal;
    const gap = Math.max(0, service - fcf - cash);
    cash = Math.max(0, cash + fcf - service);
    extra += gap;
    pvExtra += gap / (1 + target / 100) ** (i + 1);
    return {
      year: d.year + i + 1,
      fcf,
      interest,
      principal,
      cover: service ? fcf / service : null,
      gap,
      cash,
      ebitda: y.op + y.dep - loss,
    };
  });
  const last = rows[4],
    exit = last.ebitda > 0 ? last.ebitda * multiple + cash : null;
  const limit =
    exit === null
      ? null
      : exit / (1 + target / 100) ** 5 - pvExtra + loan + +d.cash - +d.debt;
  let irr = null;
  if (exit !== null && exit > last.gap) {
    let lo = -1,
      hi = Math.max(1, (exit / entry) ** 0.2);
    for (let j = 0; j < 90; j++) {
      const mid = (lo + hi) / 2;
      const fv = rows.reduce((a, b) => a * (1 + mid) + b.gap, entry);
      if (fv > exit) hi = mid;
      else lo = mid;
    }
    irr = 100 * lo;
  }
  return {
    entry,
    rows,
    exit,
    limit,
    irr,
    extra,
    moic: exit === null ? null : exit / (entry + extra),
    first: rows.find((x) => x.gap > 1e-8)?.year,
  };
}
