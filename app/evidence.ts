import { findNotes, validHits, type Hit } from "./notes.ts";
export type Word = [number, number, string];
export type Fact = {
  name: string;
  page: number;
  unit: string;
  label: string;
  values: string[];
};
export type Evidence = {
  code?: string;
  notes?: Hit[];
  company: string;
  year: number;
  basis: string;
  facts: Fact[];
};
export const rules = [
  ["매출액", "매출액|영업수익|수익매출액|매출|수익|영업수익매출액"],
  ["영업이익", "영업이익|영업손익|영업이익손실|영업손실|영업손익손실"],
  ["현금및현금성자산", "현금및현금성자산|현금과현금성자산"],
  ["유형자산", "유형자산"],
  ["자산총계", "자산총계|자산합계"],
  ["부채총계", "부채총계|부채합계"],
  ["자본총계", "자본총계|자본합계"],
  ["유동자산", "유동자산"],
  ["유동부채", "유동부채"],
  [
    "당기순이익",
    "당기순이익손실|당기순이익|당기순손익|당기순손실|당기순이익손실합계",
  ],
  [
    "영업현금흐름",
    "영업활동현금흐름|영업활동으로인한현금흐름|영업활동순현금흐름|영업활동으로부터의현금흐름",
  ],
  [
    "투자현금흐름",
    "투자활동현금흐름|투자활동으로인한현금흐름|투자활동으로부터의현금흐름",
  ],
  [
    "재무현금흐름",
    "재무활동현금흐름|재무활동으로인한현금흐름|재무활동으로부터의현금흐름",
  ],
  ["매출원가", "매출원가"],
  ["매출총이익", "매출총이익|매출총이익손실"],
  ["단기차입금", "단기차입금"],
  ["장기차입금", "장기차입금"],
  ["재고자산", "재고자산"],
  ["매출채권", "매출채권|유동매출채권|단기매출채권"],
  [
    "매출채권 및 기타채권",
    "매출채권및수취채권|매출채권및기타채권|매출채권및기타유동채권|매출채권및기타수취채권|매출채권및기타채권유동|단기매출채권및기타채권",
  ],
];
export const keys = rules.map((r) => r[0]);
const matchers = rules.map((r) => new RegExp("^(" + r[1] + ")$"));
const units: Record<string, number> = {
  원: 1e-8,
  천원: 1e-5,
  백만원: 0.01,
  억원: 1,
};
function toFact(
  label: string,
  nums: string[],
  unit: string,
  page: number,
): Fact | null {
  const short = label
    .replace(/\(주(?:석)?\s*\d.*$/, "")
    .replace(/[^가-힣]/g, "");
  const k = matchers.findIndex((re) => re.test(short));
  if (k < 0 || !units[unit]) return null;
  const values = nums.map((n) => {
    const s = n.replace(/[,\s]/g, "").replace(/^\((.+)\)$/, "-$1");
    if (!s || !Number.isFinite(+s)) return "";
    const val = ["영업손실", "당기순손실"].includes(short) ? -Math.abs(+s) : +s;
    return String(+(val * units[unit]).toFixed(8));
  });
  return { name: keys[k], page, unit, label, values };
}
export function accountFacts(
  rows: string[][],
  company: string,
  year: number,
  basis: string,
): Evidence {
  const facts: Fact[] = [];
  for (const [l, ...numbers] of rows) {
    const f = toFact(l, numbers, "원", 0);
    if (f && f.values[2] && !facts.some((x) => x.name === f.name))
      facts.push(f);
  }
  return { company, year, basis, facts };
}
export function extract(pages: Word[][]) {
  const groups: Record<string, Fact[]> = { 연결: [], 별도: [] };
  let section = "",
    basis = "",
    unit = "",
    year = 0,
    company = "",
    annual = false,
    cols: number[] = [];
  for (const [j, page] of pages.entries()) {
    const words = page.slice().sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    if (j < 12) {
      const text = words
        .map((w) => w[2])
        .join(" ")
        .replace(/\s/g, "");
      if (
        text.includes("사업보고서") &&
        text.includes("사업연도") &&
        text.includes("회사명")
      ) {
        annual = true;
        year = Number(text.match(/사업연도(20\d\d)년/)?.[1] || 0);
        company = (text.match(/회사명[:：](.*?)대표이사/)?.[1] || "")
          .replace(/주식회사|\(주\)/g, "")
          .slice(0, 75);
      }
    }
    if (!annual) continue;
    const lines = new Map<number, Word[]>();
    for (const w of words) {
      const y = Math.round(w[1]);
      if (!lines.has(y)) lines.set(y, []);
      lines.get(y)!.push(w);
    }
    for (const [y, line] of lines) {
      const t = line
        .map((w) => w[2])
        .join("")
        .replace(/\s/g, "");
      const h = t.match(
        /^(?:[24]-\d+\.)?(연결)?(재무상태표|(?:포괄)?손익계산서|현금흐름표|자본변동표)$/,
      );
      if (h) {
        basis = h[1] ? "연결" : "별도";
        section = h[2];
        unit = "";
        cols = [];
        continue;
      }
      if (/^[35]\.((연결)?재무제표)?주석|^\d+\.(연결)?재무제표주석/.test(t))
        section = "";
      if (!section || section === "자본변동표") continue;
      const u = t.match(/^\(?단위[:：](백만원|천원|억원|원)\)?$/);
      if (u) {
        unit = u[1];
        continue;
      }
      const periods = line.filter((w) => /^제\s*\d+\s*기/.test(w[2]));
      if (periods.length >= 2 && periods.length <= 3) {
        const seq = periods.map((w) => Number(w[2].match(/\d+/)?.[0]));
        cols = seq.every((n, i) => n === seq[0] - i)
          ? periods.map((w) => w[0])
          : [];
        continue;
      }
      if (!unit || !cols.length) continue;
      const numeric = line.filter(
        (w) => w[0] >= cols[0] - 5 && /^\(?-?[\d,]+\)?$/.test(w[2]),
      );
      if (!numeric.length) continue;
      const amounts = ["", "", ""];
      for (const w of numeric) {
        const col = cols.findLastIndex((x) => w[0] >= x - 5);
        if (col >= 0) amounts[2 - col] = w[2];
      }
      if (!amounts[2]) continue;
      const labels = words.filter(
        (w) => w[0] < cols[0] - 5 && Math.abs(w[1] - y) < 10,
      );
      const label = labels.map((w) => w[2]).join("");
      const fact = toFact(label, amounts, unit, j + 1);
      if (!fact || groups[basis].some((f) => f.name === fact.name)) continue;
      const k = keys.indexOf(fact.name);
      if (
        (section === "재무상태표" &&
          [2, 3, 4, 5, 6, 7, 8, 15, 16, 17, 18, 19].includes(k)) ||
        (section === "현금흐름표" && [10, 11, 12].includes(k)) ||
        (section.endsWith("손익계산서") && [0, 1, 9, 13, 14].includes(k))
      )
        groups[basis].push(fact);
    }
  }
  return Object.entries(groups)
    .filter(([, facts]) => facts.length && year)
    .map(([basis, facts]): Evidence => ({
      basis,
      company,
      year,
      facts,
      notes: findNotes(pages, basis),
    }));
}
export function validEvidence(e: Evidence) {
  return (
    !!e &&
    (e.notes === undefined || validHits(e.notes)) &&
    (e.code === undefined ||
      (typeof e.code === "string" && /^\d{8}$/.test(e.code))) &&
    typeof e.company === "string" &&
    typeof e.basis === "string" &&
    Number.isInteger(e.year) &&
    Array.isArray(e.facts) &&
    e.facts.length <= keys.length &&
    e.facts.every(
      (f) =>
        keys.includes(f.name) &&
        typeof f.label === "string" &&
        Number.isInteger(f.page) &&
        Object.hasOwn(units, f.unit) &&
        Array.isArray(f.values) &&
        f.values.length === 3 &&
        f.values.every(
          (v) => typeof v === "string" && (v === "" || Number.isFinite(+v)),
        ),
    )
  );
}
export const valueAt = (e: Evidence | undefined | null, k: number, j = 2) =>
  e?.facts.find((f) => f.name === keys[k])?.values[j] || "";
export function tie(e: Evidence, j: number) {
  const v = [4, 5, 6].map((k) => valueAt(e, k, j));
  return v.includes("")
    ? null
    : Math.round((+v[0] - +v[1] - +v[2]) * 1e8) / 1e8;
}

// Fictional case for practicing the full review without a filing or API key.
export function practice(): Evidence {
  const amounts = [
    [78, 90, 105],
    [5, 8, 12],
    [10, 12, 15],
    [12, 14, 16],
    [50, 62, 85],
    [20, 26, 40],
    [30, 36, 45],
    [35, 40, 58],
    [14, 20, 32],
    [3, 6, 9],
    [5, 4, -3],
    [-2, -3, -4],
    [0, 1, 10],
    [52, 60, 65],
    [26, 30, 40],
    [2, 3, 5],
    [2, 3, 3],
    [7, 9, 16],
    [9, 10, 20],
  ];
  return {
    company: "예시 주식회사",
    basis: "가상 사례",
    year: 2025,
    facts: amounts.map((v, i) => ({
      name: keys[i],
      label: "가상 자료",
      page: 0,
      unit: "억원",
      values: v.map(String),
    })),
    notes: [
      {
        topic: 0,
        page: 1,
        excerpt:
          "[가상 자료] 당기 특수관계자 매출 21억원 중 8억원이 결산일 현재 미회수 상태입니다.",
      },
      {
        topic: 2,
        page: 2,
        excerpt:
          "[가상 자료] 관계기업의 차입금에 대해 5억원의 지급보증을 제공했습니다.",
      },
      {
        topic: 3,
        page: 3,
        excerpt: "[가상 자료] 결산일 현재 계류 중인 소송은 없습니다.",
      },
    ],
  };
}
