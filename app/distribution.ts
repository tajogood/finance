import { forecast, valid, type Model } from "./model.ts";
export function range(d: Model) {
  if (!valid(d) || d.plan) return null;
  const spread = +(d.swing || 0);
  if (!spread) return null;
  let seed = 1559;
  function shock() {
    seed = (seed * 16807) % 2147483647;
    return ((seed / 2147483647) * 2 - 1) * spread;
  }
  const values: number[] = [];
  const m = { ...d, params: d.params.map((r) => r.slice()) };
  for (let i = 0; i < 2000; i++) {
    const a = shock(),
      b = shock();
    for (let j = 0; j < 5; j++) {
      m.params[0][j] = String(
        Math.min(1000, Math.max(-100, +d.params[0][j] + a)),
      );
      m.params[1][j] = String(
        Math.min(100, Math.max(-1000, +d.params[1][j] + b)),
      );
    }
    values.push(forecast(m).equity);
  }
  values.sort((a, b) => a - b);
  const bins = Array(24).fill(0) as number[];
  const low = values[0],
    high = values[1999];
  for (const v of values)
    bins[
      high === low
        ? 12
        : Math.min(23, Math.floor(((v - low) / (high - low)) * 24))
    ]++;
  return {
    low,
    high,
    bins,
    p10: values[199],
    median: (values[999] + values[1000]) / 2,
    p90: values[1799],
    below: d.ask ? values.filter((v) => v < +d.ask).length / 20 : null,
  };
}
