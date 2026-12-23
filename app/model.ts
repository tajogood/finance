import { goodSeries, type Series } from "./periods.ts";
import { validDocs, type DocumentRow } from "./reconcile.ts";
import { blankQuality, validQuality } from "./quality.ts";
import { validEvidence, type Evidence } from "./evidence.ts";
import { solve, type Plan } from "./drivers.ts";
export function issue(d: Model) {
  try {
    if (d.plan) solve(d.plan, +d.history[0][2]);
    return "";
  } catch (e) {
    return (e as Error).message;
  }
}
export const fields = [
  "매출 성장률",
  "영업이익률",
  "실효세율",
  "감가상각비율",
  "설비투자율",
  "순운전자본 비율",
];
export const industries = [
  "일반 기업",
  "IT · 소프트웨어",
  "제조업",
  "유통 · 커머스",
  "서비스업",
  "기타",
];
export function initial() {
  return {
    series: null as Series | null,
    plan: null as Plan | null,
    quality: blankQuality(),
    docs: [] as DocumentRow[],
    fixed: "",
    openingWC: "",
    interest: "0",
    source: "",
    evidence: null as Evidence | null,
    stage: "검토 중",
    memo: "",
    aiNote: "",
    aiStale: false,
    star: false,
    ask: "",
    deal: ["0", "5.5", "7", "20", "30"],
    answers: {} as Record<string, string>,
    swing: "2",
    name: "",
    industry: industries[0],
    year: 2025,
    history: [
      ["", "", ""],
      ["", "", ""],
    ],
    cash: "0",
    debt: "0",
    rate: "10",
    g: "1",
    params: ["8", "10", "20", "3", "4", "10"].map(
      (x) => Array(5).fill(x) as string[],
    ),
    cost: "",
    exit: "",
    holding: "5",
    label: "기본안",
  };
}
export type Model = ReturnType<typeof initial>;
export function valid(d: Model) {
  const n = (x: string, min = -1e9, max = 1e9) =>
    typeof x === "string" &&
    x.trim() !== "" &&
    Number.isFinite(+x) &&
    +x >= min &&
    +x <= max;
  return (
    !!d &&
    goodSeries(d.series) &&
    (d.docs === undefined || validDocs(d.docs)) &&
    (d.quality === undefined || validQuality(d.quality)) &&
    (d.aiStale == null || typeof d.aiStale === "boolean") &&
    (d.aiNote == null ||
      (typeof d.aiNote === "string" && d.aiNote.length <= 6000)) &&
    (d.evidence == null || validEvidence(d.evidence)) &&
    (d.memo == null || (typeof d.memo === "string" && d.memo.length <= 3000)) &&
    (d.star == null || typeof d.star === "boolean") &&
    (d.stage == null || typeof d.stage === "string") &&
    (d.deal == null ||
      (Array.isArray(d.deal) &&
        d.deal.length === 5 &&
        d.deal.every((x, i) => n(x, 0, [1e9, 100, 100, 200, 100][i])))) &&
    (d.answers == null ||
      (typeof d.answers === "object" &&
        !Array.isArray(d.answers) &&
        Object.entries(d.answers).length <= 20 &&
        Object.entries(d.answers).every(
          ([k, v]) =>
            /^[a-z]+$/.test(k) && typeof v === "string" && v.length <= 600,
        ))) &&
    (!d.ask || n(d.ask, 0.000001)) &&
    (!d.swing || n(d.swing, 0, 20)) &&
    (!d.source || typeof d.source === "string") &&
    (!d.fixed || n(d.fixed, 0)) &&
    (!d.openingWC || n(d.openingWC)) &&
    (!d.interest || n(d.interest, 0, 100)) &&
    !issue(d) &&
    typeof d.name === "string" &&
    !!d.name.trim() &&
    d.name.length <= 80 &&
    industries.includes(d.industry) &&
    Number.isInteger(d.year) &&
    d.year >= 1902 &&
    d.year <= 2195 &&
    typeof d.label === "string" &&
    d.label.length <= 80 &&
    !!d.label.trim() &&
    Array.isArray(d.history) &&
    d.history.length === 2 &&
    d.history.every(
      (row, i) =>
        Array.isArray(row) &&
        row.length === 3 &&
        row.every((x, j) => (j < 2 && x === "") || n(x, i ? -1e9 : 0)),
    ) &&
    n(d.cash, 0) &&
    n(d.debt, 0) &&
    n(d.rate, 0.01, 100) &&
    n(d.g, -50, 50) &&
    +d.rate > +d.g &&
    Array.isArray(d.params) &&
    d.params.length === 6 &&
    d.params.every(
      (row, i) =>
        Array.isArray(row) &&
        row.length === 5 &&
        row.every((x) =>
          n(
            x,
            [-100, -1000, 0, 0, 0, -1000][i],
            [1000, 100, 100, 1000, 1000, 1000][i],
          ),
        ),
    ) &&
    (d.cost === "" || n(d.cost, 0.000001)) &&
    (d.exit === "" || n(d.exit, 0)) &&
    n(d.holding, 0.1, 100)
  );
}
export function forecast(d: Model) {
  const plan = d.plan && !issue(d) ? solve(d.plan, +d.history[0][2]) : null;
  let rev = +d.history[0][2],
    wc = d.openingWC ? +d.openingWC : (rev * +d.params[5][0]) / 100;
  const r = +d.rate / 100,
    g = +d.g / 100;
  const years = Array.from({ length: 5 }, (_, i) => {
    const [growth, margin, tax, da, cap, working] = d.params.map(
      (row) => +row[i] / 100,
    );
    rev = plan ? plan[i].rev : rev * (1 + growth);
    const op = plan ? rev - plan[i].cost : rev * margin,
      taxes = Math.max(0, op) * tax,
      dep = rev * da,
      capex = rev * cap,
      delta = rev * working - wc;
    wc += delta;
    const fcf = op - taxes + dep - capex - delta,
      pv = fcf / (1 + r) ** (i + 1);
    return { rev, op, taxes, dep, capex, delta, fcf, pv };
  });
  const pv = years.reduce((s, y) => s + y.pv, 0),
    tv = (years[4].fcf * (1 + g)) / (r - g) / (1 + r) ** 5,
    ev = pv + tv,
    equity = ev + +d.cash - +d.debt;
  return { years, pv, tv, ev, equity };
}
export function statements(d: Model) {
  let cash = +d.cash,
    fixed = +(d.fixed || 0),
    wc = d.openingWC
      ? +d.openingWC
      : (+d.history[0][2] * +d.params[5][0]) / 100;
  const debt = +d.debt,
    interest = (debt * +(d.interest || 0)) / 100;
  let equity = cash + fixed + wc - debt;
  return forecast(d).years.map((y, j) => {
    const tax = (Math.max(0, y.op - interest) * +d.params[2][j]) / 100,
      net = y.op - interest - tax,
      cfo = net + y.dep - y.delta;
    cash += cfo - y.capex;
    fixed += y.capex - y.dep;
    wc += y.delta;
    equity += net;
    const total = cash + fixed + wc;
    return {
      cost: y.rev - y.op,
      interest,
      tax,
      net,
      cfo,
      invest: -y.capex,
      change: cfo - y.capex,
      cash,
      fixed,
      wc,
      total,
      debt,
      equity,
      check: total - debt - equity,
    };
  });
}
