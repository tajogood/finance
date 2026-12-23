import { rules, keys, valueAt } from "./evidence.ts";
import { amount, type Sheet } from "./imports.ts";
export const kinds = [
  "연간",
  "1분기",
  "2분기",
  "3분기",
  "4분기",
  "반기 누적",
  "3분기 누적",
];
export const scales: Record<string, number> = {
  억원: 1,
  백만원: 0.01,
  만원: 0.0001,
  천원: 0.00001,
  원: 1e-8,
};
export type Row = {
  file: string;
  company: string;
  basis: string;
  year: number;
  kind: number;
  unit: string;
  v: string[];
};
export type Series = { company: string; basis: string; rows: Row[] };
export const norm = (x: string) =>
  x.replace(/주식회사|\(주\)|㈜|\s/g, "").toLowerCase();
export function goodSeries(s: Series | null | undefined) {
  return (
    s == null ||
    (typeof s.company === "string" &&
      !!s.company.trim() &&
      ["연결", "별도"].includes(s.basis) &&
      Array.isArray(s.rows) &&
      s.rows.length > 0 &&
      s.rows.length <= 120 &&
      s.rows.every(
        (r) =>
          r &&
          typeof r.file === "string" &&
          typeof r.company === "string" &&
          (!r.company || norm(r.company) === norm(s.company)) &&
          s.basis === r.basis &&
          Number.isInteger(r.year) &&
          r.year >= 1902 &&
          r.year <= 2195 &&
          Number.isInteger(r.kind) &&
          !!kinds[r.kind] &&
          Object.hasOwn(scales, r.unit) &&
          Array.isArray(r.v) &&
          r.v.length === keys.length &&
          r.v.every(
            (n) => typeof n === "string" && (n === "" || Number.isFinite(+n)),
          ),
      ))
  );
}
function period(text: string, loose = false) {
  const s = text
    .toUpperCase()
    .replace(/\s/g, "")
    .replace(/[._/-]/g, "");
  const match = s.match(/(19\d{2}|20\d{2}|21\d{2})년?/);
  const y = Number(match?.[1] || 0);
  if (
    !loose &&
    (!match ||
      !/^(?:FY)?(?:19|20|21)\d\d년?(?:A|연간|실적|[1-4]Q|Q[1-4]|제?[1-4]분기|상반기|반기(?:누적)?|Q[1-4]누적|[1-4]분기누적|누적[1-4]분기|(?:03|06|09|12)(?:30|31)?)?$/.test(
        s,
      ))
  )
    return null;
  const rest = s.slice((match?.index || 0) + (match?.[0].length || 0));
  const token = s.replace(/(?:19|20|21)\d{2}년?/g, "");
  const q = Number(
    token.match(/Q([1-4])/)?.[1] || token.match(/([1-4])(?:분기|Q)/)?.[1] || 0,
  );
  const month = Number(rest.match(/^(03|06|09|12)/)?.[1] || 0);
  let kind =
    q ||
    (/상반기|반기보고서|반기$/.test(s)
      ? 5
      : month === 12
        ? 0
        : month || /분기보고서/.test(s)
          ? -1
          : 0);
  if (/누적|YTD/.test(s) && q)
    kind = q === 4 ? 0 : q === 3 ? 6 : q === 2 ? 5 : q === 1 ? 1 : -1;
  if (!q && /분기|하반기|누적/.test(s) && kind === 0 && month !== 12) kind = -1;
  return { year: y, kind };
}
const labels = rules.map(
  ([name, re]) => new RegExp("^(" + name + "|" + re + ")$"),
);
function account(s: string) {
  const a = s
    .replace(/\(주(?:석)?\s*\d.*$/, "")
    .replace(/[^가-힣a-zA-Z]/g, "")
    .replace(/^[IVX]+(?=[가-힣])/, "");
  if (/^(revenue|sales)$/i.test(a)) return 0;
  if (/^(ebit|operatingincome)$/i.test(a)) return 1;
  return labels.findIndex((re) => re.test(a));
}
const empty = () => keys.map(() => "");
export function parseBook(file: string, book: Sheet[]) {
  const out: Row[] = [];
  for (const { name, evidence: e } of book)
    if (e) {
      for (let j = 2; j >= 0; j--) {
        const v = keys.map((_, i) => valueAt(e, i, j));
        if (v.some(Boolean))
          out.push({
            file: (file + " · " + name + (j < 2 ? " 비교열" : "")).slice(
              0,
              150,
            ),
            company: e.company,
            basis: e.basis,
            year: e.year - 2 + j,
            kind: 0,
            unit: "억원",
            v,
          });
      }
    }
  if (out.length) return out;
  const pdf = /\.pdf$/i.test(file);
  const cover = book
    .slice(0, 3)
    .flatMap((x) => x.rows.slice(0, 45))
    .flat()
    .join("")
    .replace(/\s/g, "");
  const company = (
    cover.match(/회사명[:：](.{1,65}?)대표이사/)?.[1] ||
    book[0]?.rows
      .slice(0, 12)
      .find((r) => /^(회사명|기업명)[:：]?$/.test(r[0]?.trim()))?.[1]
      ?.trim() ||
    ""
  ).replace(/주식회사|\(주\)/g, "");
  const report = cover.match(
    /사업연도[:：]?(20\d\d)년.{0,40}?부터.{0,20}?20\d\d년(\d{1,2})월/,
  );
  for (const sheet of book) {
    let rows = sheet.rows;
    const top = rows.slice(0, 15).flat().join("").replace(/\s/g, "");
    const title = (pdf ? "" : sheet.name + " ") + file;
    const fallback = period(title, true)!;
    if (!fallback.year)
      fallback.year = Number(top.match(/(20\d\d)년/)?.[1] || 0);
    if (/(?:20\d\d)(?:E|F)(?![A-Z])|추정|예상|전망/i.test(title))
      fallback.kind = -1;
    if (report && pdf) {
      fallback.year = +report[1];
      fallback.kind =
        +report[2] === 12
          ? 0
          : +report[2] === 6
            ? 5
            : +report[2] === 9
              ? 6
              : +report[2] === 3
                ? 1
                : -1;
    }
    if (/분기보고서/.test(cover) && !report && fallback.kind === 0)
      fallback.kind = -1;
    let basis = /연결/.test(top + title)
      ? "연결"
      : /별도|개별/.test(top + title)
        ? "별도"
        : "";
    let unit =
      (top + title).match(/단위[:：]?(억원|백만원|만원|천원|원)/)?.[1] || "";
    const vertical = rows.findIndex(
      (r) =>
        /^(연도|기간|구분|년도|분기|year)$/i.test(r[0]?.trim()) &&
        r.slice(1).some((x) => account(x) >= 0),
    );
    if (vertical >= 0) {
      const block = rows.slice(vertical);
      rows = block[0].map((_, i) => block.map((r) => r[i] || ""));
    }
    let forecastOnly = false;
    let cols: { i: number; year: number; kind: number }[] = [];
    const found = new Map<string, Row>();
    let quarterPair = false;
    for (const r of rows) {
      const line = r.join("").replace(/\s/g, "");
      if (
        /^(?:[24]-\d+\.)?(연결)?(재무상태표|(?:포괄)?손익계산서|현금흐름표)$/.test(
          line,
        )
      )
        basis = line.includes("연결") ? "연결" : "별도";
      const u = line.match(/단위[:：]?(억원|백만원|만원|천원|원)/)?.[1];
      if (u) unit = u;
      let k = -1,
        pos = 0;
      for (let i = 0; i < Math.min(6, r.length); i++) {
        const idx = account(r.slice(0, i + 1).join(""));
        if (idx >= 0) {
          k = idx;
          pos = i;
          break;
        }
      }
      if (k < 0) {
        const periods = r.flatMap((s, i) => {
          const p = period(s);
          if (!p) return [];
          if (fallback.kind !== 0 && /^20\d\d년?$/.test(s))
            p.kind = fallback.kind;
          return [{ ...p, i }];
        });
        if (
          r.some((x) => /^20\d\d(?:E|F|년?\(?추정\)?)$/i.test(x.trim())) ||
          periods.length
        )
          forecastOnly = !periods.length;
        if (periods.length && periods[0].i === 0 && periods.length === r.length)
          periods.forEach((p) => p.i++);
        if (
          periods.length &&
          (periods.length >= 2 ||
            /항목|과목|구분|계정|기간|연도|분기|FY|20\d\d년|Q[1-4]|[1-4]Q/i.test(
              line,
            ) ||
            r[0] === "")
        )
          cols = periods;
        else if (/3개월.*누적/.test(line)) {
          cols = [];
          quarterPair = true;
        }
        continue;
      }
      if (forecastOnly) continue;
      const numeric = r.flatMap((s, i) =>
        i > pos && amount(s, 1) !== "" ? [i] : [],
      );
      if (!numeric.length) continue;
      let targets = cols;
      if (!targets.length) {
        let i = numeric[0],
          kind = fallback.kind;
        if (
          pdf &&
          [5, 6].includes(kind) &&
          numeric.length === 4 &&
          [0, 1, 9, 13, 14].includes(k)
        )
          i = numeric[1];
        else if (numeric.length > 1 && !(pdf && report && numeric.length === 2))
          kind = -1;
        targets = [{ i, year: fallback.year, kind }];
        if (
          quarterPair &&
          [5, 6].includes(fallback.kind) &&
          numeric.length >= 2 &&
          [0, 1, 9, 13, 14].includes(k)
        ) {
          targets = [
            {
              i: numeric[0],
              year: fallback.year,
              kind: fallback.kind === 5 ? 2 : 3,
            },
            { i: numeric[1], year: fallback.year, kind: fallback.kind },
          ];
        }
      }
      for (const { year, kind, i } of targets) {
        if (i <= pos) continue;
        const raw = r[i] || "";
        const val = amount(
          raw,
          scales[unit] || 1,
          /영업손실|당기순손실/.test(line),
        );
        if (!val) continue;
        const key = [year, kind, basis, unit, i].join("|");
        const row = found.get(key) || {
          file: (file + " · " + sheet.name + " · " + (i + 1) + "열").slice(
            0,
            150,
          ),
          company,
          year,
          kind,
          basis,
          unit,
          v: empty(),
        };
        if (row.v[k] && row.v[k] !== val) {
          const other = { ...row, v: empty(), file: row.file + " 중복" };
          other.v[k] = val;
          found.set(key + "#" + found.size, other);
          continue;
        }
        if (!row.v[k]) row.v[k] = val;
        found.set(key, row);
      }
    }
    for (const row of found.values()) if (row.v.some(Boolean)) out.push(row);
  }
  return out;
}
export const flows = [0, 1, 9, 10, 11, 12, 13, 14];
export type Point = { year: number; q: number; v: string[]; calc: number[] };
const num = (n: number) => String(+n.toFixed(8));
export function analyze(rows: Row[]) {
  const map = new Map<number, Point>(),
    conflicts = new Set<string>(),
    warnings: string[] = [];
  function get(year: number, q: number) {
    const id = 10 * year + q;
    if (!map.has(id)) map.set(id, { year, q, v: empty(), calc: [] });
    return map.get(id)!;
  }
  for (const r of rows)
    r.v.forEach((x, i) => {
      if (x === "") return;
      const p = get(r.year, r.kind);
      if (p.v[i] && p.v[i] !== x)
        conflicts.add(r.year + " " + kinds[r.kind] + " " + keys[i]);
      else p.v[i] = x;
    });
  const years = [...new Set(rows.map((r) => r.year))].sort((a, b) => a - b);
  for (const y of years) {
    const annual = get(y, 0),
      qs = [1, 2, 3, 4].map((q) => get(y, q));
    for (const i of keys.keys()) {
      const flow = flows.includes(i);
      let prev: string = "0";
      for (let j = 0; j < 4; j++) {
        const p = qs[j],
          cum = [qs[0], get(y, 5), get(y, 6), annual][j].v[i];
        const derived = flow
          ? prev !== "" && cum !== ""
            ? num(+cum - +prev)
            : ""
          : cum;
        if (!p.v[i] && derived !== "" && (j < 3 || flow || p.v.some(Boolean))) {
          p.v[i] = derived;
          p.calc.push(i);
        } else if (
          derived !== "" &&
          p.v[i] &&
          Math.abs(+p.v[i] - +derived) > 1e-7
        )
          warnings.push(y + "년 " + (j + 1) + "분기 " + keys[i] + " 불일치");
        prev =
          cum !== ""
            ? cum
            : prev !== "" && p.v[i] !== ""
              ? num(+prev + +p.v[i])
              : "";
      }
      if (!annual.v[i] && qs.every((p) => p.v[i] !== "")) {
        annual.v[i] = flow
          ? num(qs.reduce((a, p) => a + +p.v[i], 0))
          : qs[3].v[i];
        annual.calc.push(i);
      }
    }
  }
  const points = [...map.values()]
    .filter((p) => p.v.some(Boolean))
    .sort((a, b) => a.year - b.year || a.q - b.q);
  const annual = points.filter((p) => !p.q),
    quarter = points.filter((p) => p.q > 0 && p.q <= 4),
    cumulative = points.filter((p) => p.q > 4);
  const latest = quarter.filter((p) => p.v[0] || p.v[1]).at(-1);
  const last = latest
    ? Array.from({ length: 4 }, (_, j) =>
        quarter.find(
          (p) => p.year * 4 + p.q === latest.year * 4 + latest.q - j,
        ),
      )
    : [];
  const ttm = [0, 1].map((i) =>
    last.length && last.every((p) => p?.v[i])
      ? num(last.reduce((s, p) => s + +p!.v[i], 0))
      : "",
  );
  return {
    annual,
    quarter,
    cumulative,
    ttm,
    conflicts: [...conflicts],
    warnings,
  };
}
