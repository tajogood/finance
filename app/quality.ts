import { type Model } from "./model.ts";
export type Quality = {
  da: string;
  multiple: string;
  basis: string;
  items: {
    title: string;
    amount: string;
    gain: boolean;
    verified: boolean;
    proof: string;
  }[];
};
export function blankQuality(): Quality {
  return { da: "", multiple: "", basis: "", items: [] };
}
export function validQuality(q: Quality) {
  const str = (x: string, max: number) =>
    typeof x === "string" && x.length <= max;
  const num = (x: string, max = 1e9) =>
    str(x, 24) && (x === "" || (+x >= 0 && +x <= max && !!x.trim()));
  return (
    num(q.da) &&
    num(q.multiple, 100) &&
    str(q.basis, 250) &&
    Array.isArray(q.items) &&
    q.items.length <= 12 &&
    q.items.every(
      (a) =>
        a &&
        str(a.title, 80) &&
        str(a.proof, 250) &&
        num(a.amount) &&
        typeof a.gain === "boolean" &&
        typeof a.verified === "boolean",
    )
  );
}
export function quality(d: Model) {
  const q = d.quality || blankQuality();
  const included = q.items.map(
    (a) => !!(a.title.trim() && a.proof.trim() && a.verified && +a.amount > 0),
  );
  const impact = q.items.map((a, i) =>
    included[i] ? +a.amount * (a.gain ? -1 : 1) : 0,
  );
  const delta = impact.reduce((x, y) => x + y, 0);
  const op = +d.history[1][2] + delta;
  const raw = q.da !== "" ? +d.history[1][2] + +q.da : null;
  const adjusted = raw === null ? null : op + +q.da;
  const equity =
    adjusted !== null && adjusted > 0 && +q.multiple > 0
      ? adjusted * +q.multiple + +d.cash - +d.debt
      : null;
  return {
    op,
    delta,
    raw,
    adjusted,
    equity,
    impact,
    included,
    pending: included.filter((x) => !x).length,
  };
}
