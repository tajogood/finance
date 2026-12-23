import { forecast, valid, type Model } from "./model.ts";
import { tie, valueAt } from "./evidence.ts";
export const number = (x: number, n = 2) =>
  Number.isFinite(x)
    ? x.toLocaleString("ko-KR", { maximumFractionDigits: n })
    : "–";
export const percent = (v: number) =>
  Number.isFinite(v) ? number(v) + "%" : "–";
export const stages = [
  "검토 중",
  "자료 요청",
  "실사 중",
  "심의 대기",
  "보류",
  "완료",
];
export function indicators(d: Model) {
  const [r, o] = d.history;
  const growth = +r[1] > 0 && r[2] ? 100 * (+r[2] / +r[1] - 1) : NaN;
  const margin = +r[2] > 0 && o[2] ? (100 * +o[2]) / +r[2] : NaN;
  const old = +r[1] > 0 && o[1] ? (100 * +o[1]) / +r[1] : NaN;
  const e = d.evidence;
  const latest = (k: number) => valueAt(e, k);
  const leverage =
    +latest(6) > 0 && latest(5) ? (100 * +latest(5)) / +latest(6) : NaN;
  const liquid =
    +latest(8) > 0 && latest(7) ? (100 * +latest(7)) / +latest(8) : NaN;
  const notes: string[] = [];
  if (isFinite(margin - old))
    notes.push(
      "영업이익률이 전년 " +
        percent(old) +
        "에서 " +
        percent(margin) +
        "로 " +
        number(Math.abs(margin - old)) +
        "%p " +
        (margin >= old ? "상승" : "하락") +
        "했습니다.",
    );
  if (e) {
    if (e.year !== d.year || (e.company && e.company !== d.name))
      notes.push(
        "현재 회사명 또는 기준연도가 원본과 다릅니다. 출처를 확인하세요.",
      );
    if (
      [0, 1].some((i) => d.history[i].some((v, j) => v !== valueAt(e, i, j))) ||
      d.cash !== (latest(2) || "0") ||
      d.fixed !== latest(3)
    )
      notes.push(
        "일부 입력값이 가져온 공시와 다릅니다. 아래 원본과 대조하세요.",
      );
    if (tie(e, 2) !== 0)
      notes.push(
        tie(e, 2) === null
          ? "자산·부채·자본 중 누락 항목이 있습니다."
          : "자산과 부채·자본 합계에 차이가 있습니다. 단위와 반올림을 확인하세요.",
      );
    if (+latest(10) < 0 && +latest(9) > 0)
      notes.push(
        "흑자에도 영업현금흐름이 음수입니다. 매출채권과 재고 변동을 확인하세요.",
      );
    if (latest(6) && +latest(6) <= 0)
      notes.push("자본총계가 0 이하입니다. 부채비율 산출을 생략했습니다.");
    if (liquid < 100)
      notes.push(
        "유동부채가 유동자산보다 큽니다. 단기 자금 계획을 확인하세요.",
      );
    if (!+d.debt)
      notes.push(
        "이자발생부채가 0입니다. 사채·리스부채·차입금 주석을 확인해야 지분가치 과대평가를 줄일 수 있습니다.",
      );
  }
  return { growth, margin, leverage, liquid, notes };
}
export function cases(d: Model) {
  const swing = Number(d.swing || 0);
  return [-1, 0, 1].map((sign, i) => {
    const a = sign * swing;
    const params = d.params.map((r, j) =>
      r.map((v) => String(+v + (!d.plan && j < 2 ? a : 0))),
    );
    const m = { ...d, params, rate: String(+d.rate - (d.plan ? a : 0)) };
    return {
      name: ["하방", "기준", "상방"][i],
      m,
      f: valid(m) ? forecast(m) : null,
    };
  });
}
export function hurdle(d: Model) {
  if (d.plan || !+d.ask || !valid(d)) return null;
  const calc = (n: number) =>
    forecast({ ...d, params: [Array(5).fill(String(n)), ...d.params.slice(1)] })
      .equity - Number(d.ask);
  let l = -50,
    r = 100;
  let last = calc(l);
  if (last > 0 || calc(r) < 0) return null;
  for (let i = l + 1; i <= r; i++) {
    const now = calc(i);
    if (now <= last) return null;
    last = now;
  }
  for (let i = 0; i < 48; i++) {
    const mid = (l + r) / 2;
    if (calc(mid) > 0) r = mid;
    else l = mid;
  }
  return (l + r) / 2;
}
