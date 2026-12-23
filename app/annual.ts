import { keys, type Evidence } from "./evidence.ts";
type RecordRow = [string, string, Record<string, (number | null)[]>];
export type Archive = Record<string, RecordRow>;
export function annual(row: RecordRow) {
  const v = (i: number, j = 2) =>
    row[2][i]?.[j] != null ? row[2][i][j]! / 1e8 : undefined;
  return {
    sales: v(0),
    op: v(1),
    prior: v(0, 1),
    debt: v(5),
    equity: v(6),
    receipt: row[1],
    raw: row,
  };
}
export function original(
  row: RecordRow,
  code: string,
  company: string,
  year: number,
  basis: string,
): Evidence {
  return {
    company,
    year,
    code,
    basis: basis === "CFS" ? "연결" : "별도",
    facts: Object.entries(row[2]).map(([key, nums]) => ({
      name: keys[+key],
      label: "DART " + row[1],
      unit: "원",
      page: 0,
      values: nums.map((x) => (x === null ? "" : String(x / 1e8))),
    })),
  };
}
