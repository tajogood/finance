import { keys, valueAt, type Evidence } from "./evidence.ts";
import type { Model } from "./model.ts";
export type DocumentRow = {
  name: string;
  company: string;
  year: number;
  basis: string;
  values: (number | null)[];
  pages: number[];
};
export const documentRow = (name: string, e: Evidence): DocumentRow => ({
  name: name.slice(0, 120),
  company: e.company,
  year: e.year,
  basis: e.basis,
  values: keys.map((k, i) => (valueAt(e, i) ? +valueAt(e, i) : null)),
  pages: keys.map((k) => e.facts.find((f) => f.name === k)?.page || 0),
});
export function validDocs(a: DocumentRow[]) {
  return (
    Array.isArray(a) &&
    a.length <= 6 &&
    a.every(
      (d) =>
        d &&
        typeof d.name === "string" &&
        d.name.length <= 120 &&
        typeof d.company === "string" &&
        d.company.length <= 90 &&
        Number.isInteger(d.year) &&
        typeof d.basis === "string" &&
        d.basis.length <= 16 &&
        Array.isArray(d.values) &&
        d.values.length <= keys.length &&
        d.values.every((x) => x === null || Number.isFinite(x)) &&
        Array.isArray(d.pages) &&
        d.pages.length <= keys.length &&
        d.pages.every(Number.isInteger),
    )
  );
}
export function reconcile(d: Model) {
  const norm = (s: string) =>
    s.replace(/주식회사|\(주\)|\s/g, "").toLowerCase();
  const basis = d.evidence?.basis || "입력";
  const reference = d.evidence ? documentRow("원본", d.evidence) : null;
  const anchor = reference?.values.slice() || Array(keys.length).fill(null);
  anchor[0] = d.history[0][2] ? +d.history[0][2] : null;
  anchor[1] = d.history[1][2] ? +d.history[1][2] : null;
  if (d.fixed) anchor[3] = +d.fixed;
  if (reference?.values[2] != null || +d.cash) anchor[2] = +d.cash;
  return (d.docs || []).map((doc, index) => {
    const reason =
      norm(doc.company) !== norm(d.name)
        ? "기업 불일치"
        : doc.year !== d.year
          ? "연도 불일치"
          : doc.basis !== basis
            ? "연결·별도 불일치"
            : reference &&
                (norm(reference.company) !== norm(d.name) ||
                  reference.year !== d.year)
              ? "기준 원본 불일치"
              : "";
    const rows = reason
      ? []
      : doc.values.flatMap((v, i) =>
          v == null || anchor[i] == null
            ? []
            : [
                {
                  account: keys[i],
                  a: anchor[i] as number,
                  b: v,
                  delta: v - anchor[i],
                  page: doc.pages[i] || 0,
                  diff: Math.abs(v - anchor[i]) > 0.00500001,
                },
              ],
        );
    return { index, doc, reason, rows, diffs: rows.filter((x) => x.diff) };
  });
}
export function checks(d: Model) {
  return reconcile(d).map((x) => ({
    document: x.index + 1,
    reason: x.reason || (!x.rows.length ? "공통 항목 없음" : ""),
    common: x.rows.length,
    differences: x.diffs,
  }));
}
