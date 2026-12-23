export type Driver = { name: string; values: string[]; expression: string };
export type Plan = { rows: Driver[]; sales: string; cost: string };
const samples: Record<string, [string, number, number, string, string]> = {
  "IT · 소프트웨어": [
    "고객수",
    1000,
    0.001,
    "고객수 * 단가 * 12",
    "매출 * 원가율 / 100 + 고정비",
  ],
  제조업: [
    "판매량",
    10000,
    0.01,
    "판매량 * 단가",
    "판매량 * 단위원가 + 고정비",
  ],
  "유통 · 커머스": [
    "주문수",
    50000,
    0.002,
    "주문수 * 단가",
    "매출 * 원가율 / 100 + 고정비",
  ],
  서비스업: [
    "이용건수",
    20000,
    0.005,
    "이용건수 * 단가",
    "이용건수 * 단위원가 + 고정비",
  ],
  "일반 기업": [
    "판매량",
    1000,
    0.1,
    "판매량 * 단가",
    "매출 * 원가율 / 100 + 고정비",
  ],
};
export const variable = (name: string, v: number): Driver => ({
  name,
  values: Array(5).fill(String(v)),
  expression: "",
});
export function template(industry: string, base: number): Plan {
  const [label, n, p, sales, cost] = samples[industry] || samples["일반 기업"];
  const price =
    base > 0 ? base / n / (industry === "IT · 소프트웨어" ? 12 : 1) : p;
  return {
    sales,
    cost,
    rows: [
      {
        ...variable(label, n),
        values: Array.from({ length: 5 }, (_, i) =>
          String(Math.round(n * 1.08 ** (i + 1))),
        ),
      },
      variable("단가", price),
      cost.includes("원가율")
        ? variable("원가율", 60)
        : variable("단위원가", price * 0.6),
      variable("고정비", +(base || 100) * 0.3),
    ],
  };
}
function expr(s: string, get: (k: string) => number) {
  if (typeof s !== "string" || s.length > 150)
    throw Error("수식은 150자 이내로 입력하세요.");
  const tokens =
    s.match(/[A-Za-z가-힣_][A-Za-z0-9가-힣_]*|\d+(?:\.\d+)?|[^\s]/g) || [];
  let i = 0;
  function atom(): number {
    const x = tokens[i++];
    if (x === "(") {
      const v = sum();
      if (tokens[i++] !== ")") throw Error("괄호를 확인하세요.");
      return v;
    }
    if (x === "-") return -atom();
    if (x && /^\d/.test(x)) return Number(x);
    if (x && /^[a-zA-Z가-힣_]/.test(x)) return get(x);
    throw Error("숫자 또는 변수명이 필요합니다.");
  }
  function mul() {
    let a = atom();
    while (["*", "/"].includes(tokens[i])) {
      const op = tokens[i++],
        b = atom();
      if (op === "/" && !b) throw Error("0으로 나눌 수 없습니다.");
      a = op === "*" ? a * b : a / b;
    }
    return a;
  }
  function sum() {
    let a = mul();
    while (["+", "-"].includes(tokens[i])) {
      const op = tokens[i++],
        b = mul();
      a = op === "+" ? a + b : a - b;
    }
    return a;
  }
  const v = sum();
  if (i !== tokens.length || !Number.isFinite(v) || Math.abs(v) > 1e15)
    throw Error("수식 또는 계산 범위를 확인하세요.");
  return v;
}
export function solve(p: Plan, base: number) {
  if (!Array.isArray(p.rows) || p.rows.length > 24)
    throw Error("변수는 최대 24개입니다.");
  const names = new Set(["매출", "전년매출", "연차"]);
  for (const r of p.rows) {
    if (
      typeof r.name !== "string" ||
      !/^[A-Za-z가-힣_][A-Za-z0-9가-힣_]{0,23}$/.test(r.name) ||
      names.has(r.name)
    )
      throw Error("변수명 중복 또는 형식 오류 · " + r.name);
    names.add(r.name);
    if (
      !Array.isArray(r.values) ||
      r.values.length !== 5 ||
      r.values.some(
        (v) =>
          typeof v !== "string" ||
          !v.trim() ||
          !Number.isFinite(+v) ||
          Math.abs(+v) > 1e15,
      ) ||
      typeof r.expression !== "string"
    )
      throw Error(r.name + " 입력값을 확인하세요.");
  }
  let prev = base;
  return Array.from({ length: 5 }, (_, j) => {
    const cache = new Map<string, number>([
        ["전년매출", prev],
        ["연차", j + 1],
      ]),
      stack = new Set<string>();
    function get(k: string): number {
      if (cache.has(k)) return cache.get(k)!;
      if (stack.has(k)) throw Error("순환 참조 · " + k);
      stack.add(k);
      const row = p.rows.find((r) => r.name === k);
      if (!row && k !== "매출") throw Error("정의되지 않은 변수 · " + k);
      const v = !row
        ? expr(p.sales, get)
        : row.expression.trim()
          ? expr(row.expression, get)
          : +row.values[j];
      stack.delete(k);
      cache.set(k, v);
      return v;
    }
    const rev = get("매출"),
      cost = expr(p.cost, get);
    if (rev < 0 || cost < 0)
      throw Error("매출과 영업비용은 음수가 될 수 없습니다.");
    const values = p.rows.map((r) => get(r.name));
    prev = rev;
    return { rev, cost, values };
  });
}
