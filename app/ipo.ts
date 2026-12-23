export const metrics = ["PER", "PBR", "PSR", "EV/EBITDA"];
export const units = [
  "주당순이익 EPS",
  "주당순자산 BPS",
  "주당매출 SPS",
  "주당 EBITDA",
];
export const peer = () => ({
  name: "",
  code: "",
  base: "",
  now: "",
  multiple: "",
  debt: "",
  use: true,
  stamp: "",
});
export type Peer = ReturnType<typeof peer>;
export const blank = () => ({
  name: "",
  code: "",
  date: "",
  ref: "",
  offer: "",
  metric: 0,
  base: "",
  multiple: "",
  discount: "",
  debt: "",
  rate: "0",
  years: "0",
  haircut: "0",
  price: "",
  open: "",
  stamp: "",
  weight: "35",
  stop: "10",
  float: "",
  lock: "",
  industry: "",
  peers: [peer(), peer(), peer()],
  notes: "",
});
export type IPO = ReturnType<typeof blank>;
export const demo = (): IPO => ({
  ...blank(),
  name: "가상기업 · 연습",
  offer: "15000",
  base: "1000",
  multiple: "20",
  discount: "25",
  peers: [
    ["가상 A", "30000", "27000", "16"],
    ["가상 B", "40000", "36000", "18"],
    ["가상 C", "25000", "22500", "26"],
  ].map(([name, base, now, multiple]) => ({
    ...peer(),
    name,
    base,
    now,
    multiple,
  })),
});
export const sample = `2026-12-22 데스틴파워 188.5 44.5
2026-12-21 인터엑스 121.2 58.5
2026-12-18 다비오 51.3 180
2026-12-11 엔키화이트햇 143.3 239.4
2026-11-30 유캐스트 -26.1 -27.9
2026-11-24 엠비디 -15.3 -39.6
2026-11-20 하나에어로 77.7 6.1
2026-11-18 에이엘로봇 -14.2 -24.3
2026-11-17 옵토닉스 158.3 51.4
2026-11-16 영광와이케이엠씨 47 -16.4`;
export function quantile(data: number[], q = 0.5) {
  const a = data.filter(Number.isFinite).sort((a, b) => a - b);
  if (!a.length) return NaN;
  const k = (a.length - 1) * q,
    i = Math.floor(k);
  return a[i] + ((a[i + 1] ?? a[i]) - a[i]) * (k - i);
}
export function parseMarket(text: string, asOf: string, listing: string) {
  const seen = new Set<string>();
  const all = text
    .trim()
    .split(/\n/)
    .map((line) => {
      const [date, name, o, c, d] = line
        .trim()
        .replaceAll("%", "")
        .split(/[,\s]+/);
      return { date, name, o: Number(o), c: Number(c), d: Number(d) };
    })
    .filter((r) => {
      const age = (Date.parse(asOf) - Date.parse(r.date)) / 86400000;
      if (
        !r.name ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
        !(age >= 0 && age <= 60) ||
        (listing && r.date >= listing) ||
        seen.has(r.name) ||
        ![r.o, r.c].every((x) => x >= -40 && x <= 300)
      )
        return false;
      seen.add(r.name);
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 20);
  const opens = all.map((r) => r.o),
    closes = all.map((r) => r.c);
  const paired = all.filter((r) => Number.isFinite(r.d) && r.d >= -100);
  return {
    all,
    opens,
    closes,
    open: quantile(opens),
    close: quantile(closes),
    win: (100 * all.filter((r) => r.c > 0).length) / all.length,
    fade: (100 * all.filter((r) => r.o > r.c).length) / all.length,
    day5: quantile(paired.map((r) => r.d)),
    paired: paired.length,
    hold: quantile(paired.map((r) => 100 * ((100 + r.d) / (100 + r.c) - 1))),
  };
}
export function reprice(p: Peer, ev: boolean) {
  const a = +p.base,
    b = +p.now,
    m = +p.multiple;
  if (!(a > 0 && b > 0 && m > 0) || (ev && (!p.debt || a + +p.debt <= 0)))
    return NaN;
  const debt = ev ? +p.debt : 0;
  return (m * (b + debt)) / (a + debt);
}
export const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
export function evaluate(s: IPO, text: string, asOf: string) {
  const ev = s.metric === 3,
    market = parseMarket(text, asOf, s.date);
  const seen = new Set<string>();
  const peers = s.peers.map((p) => {
    const id = p.code.trim().toUpperCase() || p.name.trim();
    const multiple = reprice(p, ev);
    const reason = !p.use
      ? "제외"
      : !id
        ? "이름 필요"
        : seen.has(id)
          ? "중복"
          : s.code && p.code === s.code
            ? "본인"
            : !(+p.multiple > 0)
              ? "배수 필요"
              : "";
    if (!reason) seen.add(id);
    return { ...p, updated: multiple, reason };
  });
  const included = peers.filter((p) => !p.reason),
    valid = included.filter((p) => p.updated > 0 && Number.isFinite(p.updated));
  const original = mean(included.map((p) => +p.multiple)),
    current = valid.map((p) => p.updated);
  const central = quantile(current),
    old = quantile(valid.map((p) => +p.multiple));
  const pv =
    +s.base > 0 && +s.years >= 0 && +s.rate >= 0
      ? +s.base / (1 + +s.rate / 100) ** +s.years
      : NaN;
  const debt = ev ? (s.debt ? +s.debt : NaN) : 0;
  const price = (x: number) => (x > 0 ? Math.max(0, pv * x - debt) : NaN);
  const filed = price(+s.multiple),
    offer = +s.offer > 0 ? +s.offer : NaN;
  const discount =
    s.discount && +s.discount >= 0 && +s.discount < 100 ? +s.discount : NaN;
  const implied = filed * (1 - discount / 100);
  const enough = valid.length >= 2 && valid.length === included.length;
  const fair = (x: number) =>
    enough && +s.haircut >= 0 && +s.haircut < 100
      ? price(x) * (1 - +s.haircut / 100)
      : NaN;
  const value = fair(central);
  const w =
    market.all.length >= 5 ? Math.min(1, Math.max(0, +s.weight / 100)) : 0;
  const scenarios = [0.25, 0.5, 0.75].map((q) => {
    const intrinsic = fair(quantile(current, q));
    const premium = quantile(market.closes, q);
    const target =
      intrinsic * (1 - w) + (w ? offer * (1 + premium / 100) * w : 0);
    return {
      intrinsic,
      premium,
      target: Math.max(0.6 * offer, Math.min(4 * offer, target)),
    };
  });
  const targets = scenarios.map((x) => x.target);
  const stop = +s.stop > 0 && +s.stop < 100 ? offer * (1 - +s.stop / 100) : NaN;
  const status = !(offer > 0 && value > 0)
    ? "입력 확인"
    : offer < scenarios[0].intrinsic
      ? "비교 구간 하단 미만"
      : offer > scenarios[2].intrinsic
        ? "비교 구간 상단 초과"
        : "비교 구간 안";
  return {
    peers,
    valid,
    original,
    central,
    old,
    pv,
    offer,
    filed,
    implied,
    value,
    market,
    scenarios,
    targets,
    stop,
    status,
    enough,
    w,
  };
}
export function peerPaste(text: string) {
  return text.split(/\n/).flatMap((line) => {
    const [name, code, base, now, multiple, debt = ""] = line
      .trim()
      .split(/\t+| +/)
      .map((x) => x.replaceAll(",", "").replace(/배$/, ""));
    if (
      !name ||
      !/^([0-9A-Z]{6}|-)$/i.test(code) ||
      !(+base > 0 && +now > 0 && +multiple > 0)
    )
      return [];
    return [
      {
        ...peer(),
        name,
        code: code === "-" ? "" : code.toUpperCase(),
        base,
        now,
        multiple,
        debt,
      },
    ];
  });
}
export function hints(lines: { page: string; text: string }[]) {
  const finders: [keyof IPO, string, RegExp][] = [
    [
      "offer",
      "확정 공모가",
      /(?:확정공모가(?:격|액)?|확정발행가액|주당공모가액)[:：]?([\d,]+)원/,
    ],
    [
      "base",
      "주당순이익",
      /(?:적용주당순이익|주당순이익|적용EPS|환산EPS)(?:\(EPS\))?[:：]?([\d,.]+)원/,
    ],
    ["multiple", "적용 PER", /(?:적용PER|평균PER|PER평균)[:：]?([\d.]+)배/i],
    [
      "float",
      "유통 가능 비율",
      /(?:상장일유통가능비율|유통가능물량비율)[:：]?([\d.]+)%/,
    ],
  ];
  const seen = new Set<string>();
  return lines
    .flatMap(({ page, text }) =>
      finders.flatMap(([field, label, re]) => {
        const m = text.replace(/\s/g, "").match(re),
          v = m?.[1].replaceAll(",", "");
        if (!v || !(+v > 0 && Number.isFinite(+v)) || seen.has(field + v))
          return [];
        seen.add(field + v);
        return [{ field, label, v, page, text }];
      }),
    )
    .slice(0, 24);
}
