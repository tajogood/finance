import { initial, valid, forecast } from "./app/model.ts";
import assert from "node:assert/strict";
const d = initial();
assert(!valid(d));
d.name = "Example";
d.history = [
  ["", "", "100"],
  ["", "", "10"],
];
d.params = [0, 10, 20, 3, 4, 10].map((v) => Array(5).fill(String(v)));
d.cash = "15";
d.debt = "8";
d.g = "0";
assert(valid(d));
const f = forecast(d);
assert(Math.abs(f.equity - 77) < 1e-9);
assert(f.years.every((y) => y.fcf === 7));
d.params[0][0] = "10";
assert(Math.abs(forecast(d).years[0].delta - 1) < 1e-9);
assert(Math.abs(forecast(d).years[0].fcf - 6.7) < 1e-9);
d.g = d.rate;
assert(!valid(d));
console.log("DCF checks passed");
import { template, solve } from "./app/drivers.ts";
import { industries, statements } from "./app/model.ts";
import { detect } from "./app/imports.ts";
d.g = "1";
d.fixed = "12";
d.interest = "5";
for (const i of industries) {
  d.plan = template(i, 100);
  assert(valid(d));
  assert(statements(d).every((r) => Math.abs(r.check) < 1e-7));
  assert(Math.abs(forecast(d).years[0].rev - 108) < 1e-6);
}
d.plan.sales = "전년매출 * (1 + 0.05)";
assert.equal(solve(d.plan, 100)[0].rev, 105);
d.plan.sales = "매출+2";
assert(!valid(d));
d.plan.sales = "전년매출/0";
assert(!valid(d));
d.plan.sales = "notDefined";
assert(!valid(d));
assert.deepEqual(
  detect(
    [
      ["매출액", "1,000", "2,000", "3,000"],
      ["영업이익(손실)", "(50)", "20", "30"],
    ],
    false,
    0.01,
  ).slice(0, 2),
  [
    ["10", "20", "30"],
    ["-0.5", "0.2", "0.3"],
  ],
);
console.log(
  "Business models, statements, formula and statement row checks passed",
);
assert.deepEqual(
  detect(
    [
      ["항목", "2025", "2024", "2023"],
      ["매출액", "300", "", "100"],
    ],
    false,
    1,
    2025,
  )[0],
  ["100", "", "300"],
);
assert.deepEqual(detect([["매출액", "100", "미기재", "300"]], false, 1)[0], [
  "100",
  "",
  "300",
]);
assert.deepEqual(
  detect(
    [
      ["항목", "'24", "'25", "'26"],
      ["매출액", "300", "200", "100"],
    ],
    false,
    1,
    2025,
  )[0],
  ["", "300", "200"],
);
import { hurdle, cases, indicators } from "./app/analysis.ts";
import { accountFacts, extract, tie } from "./app/evidence.ts";
const q = initial();
Object.assign(q, {
  name: "Test",
  history: [
    ["80", "90", "100"],
    ["8", "9", "10"],
  ],
});
q.ask = String(forecast(q).equity);
assert(Math.abs(hurdle(q) - 8) < 1e-6);
assert(cases(q)[2].f.equity > cases(q)[0].f.equity);
assert.equal(indicators(q).margin, 10);
q.evidence = accountFacts(
  [
    ["자산총계", "100", "100", "100"],
    ["부채총계", "50", "50", "50"],
    ["자본총계", "50", "50", "50"],
  ],
  "Test",
  2025,
  "연결",
);
assert(valid(q));
assert.equal(tie(q.evidence, 2), 0);
const pdfWords = [
  [
    [50, 750, "사업보고서"],
    [50, 700, "사업연도"],
    [50, 680, "2025년"],
    [50, 600, "회사명 : 테스트 대표이사"],
    [250, 550, "연결 재무상태표"],
    [455, 500, "(단위 : 백만원)"],
    [175, 470, "제 3 기"],
    [299, 470, "제 2 기"],
    [423, 470, "제 1 기"],
    [74, 420, "현금및현금성자산"],
    [52, 404, "(주3,4)"],
    [217, 412, "1,000"],
    [367, 412, "800"],
    [485, 412, "500"],
  ],
];
assert.deepEqual(extract(pdfWords)[0].facts[0].values, ["5", "8", "10"]);
console.log("source, review, reverse DCF and scenario checks passed");

import { inspect, simulate } from "./app/deal.ts";
{
  const m = {
    ...initial(),
    name: "test",
    history: [
      ["78", "90", "105"],
      ["5", "8", "12"],
    ],
    cash: "15",
    debt: "8",
    ask: "120",
    deal: ["60", "5.5", "7", "20", "30"],
  };
  const b = simulate(m);
  assert.equal(b.entry, 53);
  assert.equal(b.first, 2026);
  assert(Math.abs(b.rows[0].gap - 8.202) < 1e-8);
  assert(Math.abs(b.rows.reduce((a, r) => a + r.principal, 0) - 60) < 1e-8);
  assert(Math.abs(b.rows.reduce((a, r) => a + r.interest, 0) - 9.9) < 1e-8);
  assert(Math.abs(simulate({ ...m, ask: String(b.limit) }).irr - 20) < 1e-8);
  assert(simulate(m, true).extra > b.extra);
  assert.equal(simulate(m, true).exit, null);
  assert.equal(simulate({ ...m, ask: "40" }), null);
  assert.equal(
    simulate({ ...m, deal: ["0", "5", "7", "20", "0"] }).rows[0].cover,
    null,
  );
  assert.equal(inspect(m).find((x) => x.id === "ar").flag, null);
  m.evidence = {
    company: m.name,
    year: m.year,
    basis: "연결",
    facts: [
      {
        name: "매출채권",
        page: 23,
        label: "매출채권",
        unit: "억원",
        values: ["9", "10", "20"],
      },
    ],
  };
  assert.equal(inspect(m).find((x) => x.id === "ar").flag, true);
  assert(!valid({ ...m, deal: ["60", "5", "7", "20", "101"] }));
  assert(valid({ ...m, answers: { ar: "확인" } }));
  console.log("Acquisition, IRR, stress, diligence checks passed");
}
import { practice, validEvidence } from "./app/evidence.ts";
import { findNotes } from "./app/notes.ts";
{
  const example = practice();
  assert(validEvidence(example));
  assert(
    !validEvidence({
      ...example,
      notes: [{ topic: 22, excerpt: "", page: 1 }],
    }),
  );
  const m = {
    ...initial(),
    name: example.company,
    evidence: example,
    history: example.facts.slice(0, 2).map((f) => f.values),
    debt: "8",
  };
  assert(valid(m));
  assert(inspect(m).filter((x) => x.flag).length >= 3);
  const pages = [
    "특수관계자",
    "목차",
    "",
    "",
    "3. 연결재무제표 주석",
    "관계기업에 대한 지급보증",
    "4. 재무제표",
    "5. 재무제표 주석",
    "특수관계자 거래",
    "6. 배당에 관한 사항",
    "소송",
  ].map((t) => [[1, 1, t]]);
  assert.deepEqual(
    findNotes(pages, "연결").map((x) => x.page),
    [6],
  );
  assert.deepEqual(
    findNotes(pages, "별도").map((x) => x.page),
    [9],
  );
  console.log("Note scope, validation and demo passed");
}
import { quality } from "./app/quality.ts";
import { range } from "./app/distribution.ts";
import { workbook } from "./app/export.ts";
import { unzipSync, strFromU8 } from "fflate";
{
  const a = {
    title: "이전",
    proof: "계약서",
    gain: false,
    verified: true,
    amount: "2",
  };
  const d = {
    ...initial(),
    name: "=1+2",
    history: [
      ["78", "90", "105"],
      ["5", "8", "12"],
    ],
    cash: "15",
    debt: "8",
    ask: "120",
    deal: ["60", "5.5", "7", "20", "30"],
    quality: {
      da: "3",
      multiple: "7",
      basis: "예시",
      items: [a, { ...a, gain: true, amount: "1" }, { ...a, proof: "" }],
    },
  };
  assert(valid(d));
  assert.equal(quality(d).equity, 119);
  assert.equal(quality(d).pending, 1);
  const old = structuredClone(d);
  delete old.quality;
  assert(valid(old));
  assert.equal(quality(old).equity, null);
  const r = range(d);
  assert.deepEqual(r, range(d));
  assert.equal(
    r.bins.reduce((a, b) => a + b),
    2000,
  );
  assert(r.p10 < r.median && r.p90 > r.median);
  const bytes = workbook(d);
  const z = unzipSync(bytes);
  assert(strFromU8(z["xl/worksheets/sheet1.xml"]).includes(">=1+2</t>"));
  assert(
    strFromU8(z["xl/worksheets/sheet2.xml"]).includes(
      "B12+Assumptions!B10-Assumptions!B11",
    ),
  );
  console.log(
    "Distribution, normalization, workbook passed",
    r.p10,
    r.median,
    r.p90,
    r.below,
  );
}
import { documentRow, reconcile, checks } from "./app/reconcile.ts";
import { deck } from "./app/slides.ts";
{
  const e = practice();
  const doc = documentRow("private.pdf", e);
  const m = {
    ...initial(),
    name: e.company,
    history: e.facts.slice(0, 2).map((x) => x.values),
    cash: "15",
    evidence: e,
    docs: [doc],
  };
  assert(valid(m));
  assert.equal(reconcile(m)[0].diffs.length, 0);
  doc.values[0] += 7;
  assert.equal(checks(m)[0].differences[0].delta, 7);
  assert(!JSON.stringify(checks(m)).includes("private.pdf"));
  doc.year--;
  assert.equal(checks(m)[0].reason, "연도 불일치");
  const ppt = await deck(m);
  const z = unzipSync(
    new Uint8Array(await ppt.write({ outputType: "arraybuffer" })),
  );
  assert.equal(
    Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+.xml$/.test(k)).length,
    8,
  );
  console.log("Cross-document reconciliation and PPT verified");
}
import { capacity, proposals, explain } from "./app/negotiation.ts";
{
  const m = {
    ...initial(),
    name: "demo",
    history: [
      ["78", "90", "105"],
      ["5", "8", "12"],
    ],
    cash: "15",
    debt: "8",
    ask: "120",
    deal: ["60", "5.5", "7", "20", "30"],
  };
  const [a, b, c] = proposals(m);
  assert.equal(capacity(m), 27.83);
  assert.equal(c.base.extra, 0);
  assert(b.base.irr >= 20);
  assert.equal(a.base.first, 2026);
  assert(explain(m, "대출은 얼마나?").body.includes("27.83"));
  assert.equal(m.deal[0], "60");
  console.log("Negotiation passed", a.base.extra, b.m.ask, c.base.entry);
}
import { clipboard, amount } from "./app/imports.ts";
const clip = clipboard(
  "단위: 백만원\n항목 2025 2024 2023 2026E\n매출액 10,500 9,000 8,000 12,000\n영업이익 1,200 500 (300) 1,500",
);
assert.deepEqual(detect(clip.rows, false, clip.scale, 2025).slice(0, 2), [
  ["80", "90", "105"],
  ["-3", "5", "12"],
]);
assert.deepEqual(detect(clip.rows, false, clip.scale, 2026)[0], [
  "90",
  "105",
  "",
]);
assert.deepEqual(detect([["영업손실", "(3)", "", "△5"]], false, 1)[1], [
  "-3",
  "",
  "-5",
]);
assert.equal(amount("5,000만원", 1), "0.5");
assert.equal(amount("0", 1), "0");
assert.equal(amount("1,23", 1), "");
assert.throws(() => clipboard("단위: 백만원\n단위: 원"));
assert.throws(() => clipboard("2024 1분기"));
assert.throws(() => clipboard("연결 매출\n별도 매출"));
console.log("Paste and loss checks passed");
assert.deepEqual(
  detect(
    clipboard("연도 매출 영업이익\n2025 100 (5)\n2024 80 3").rows,
    false,
    1,
    2025,
  )[1],
  ["", "3", "-5"],
);
import { parseBook, analyze, goodSeries } from "./app/periods.ts";
{
  const book = (header, values, filename = "연결.xlsx") =>
    parseBook(filename, [
      {
        name: "실적",
        rows: [
          ["회사명", "테스트"],
          ["단위: 백만원"],
          ["계정", ...header],
          ["매출액", ...values],
          ["영업이익", ...values.map((x) => String(+x / 10))],
          ["자산총계", ...values],
        ],
      },
    ]);
  const f = book(
    ["2025", "2024", "2023", "2022", "2021", "2026E"],
    ["500", "400", "300", "200", "100", "800"],
  );
  assert.equal(f.length, 5);
  assert.equal(analyze([...f, ...f]).annual.length, 5);
  assert.equal(analyze([...f, ...f]).conflicts.length, 0);
  assert(analyze([...f, ...book(["2025"], ["550"])]).conflicts.length);
  assert(goodSeries({ company: "테스트", basis: "연결", rows: f }));
  assert(!goodSeries({ company: "다른기업", basis: "연결", rows: f }));
  const quarters = book(
    ["2024Q1", "2024년 반기", "2024년 3분기 누적", "2024년"],
    ["100", "300", "600", "1000"],
  );
  const result = analyze(quarters);
  assert.deepEqual(
    result.quarter.map((p) => p.v[0]),
    ["1", "2", "3", "4"],
  );
  assert.deepEqual(
    result.quarter.map((p) => p.v[4]),
    ["1", "3", "6", "10"],
  );
  assert.deepEqual(result.ttm, ["10", "1"]);
  const years = analyze(
    book(
      ["2023Q4", "2024Q1", "2024Q2", "2024Q3", "2024Q4", "2025Q1"],
      ["100", "200", "300", "400", "500", "600"],
    ),
  );
  assert.deepEqual(years.ttm, ["18", "1.8"]);
  assert.equal(years.annual[0].v[0], "14");
  assert.equal(years.annual[0].v[4], "5");
  assert.equal(
    analyze(quarters.slice(1)).quarter.some((p) => p.q === 2 && p.v[0]),
    false,
  );
  assert.equal(analyze(quarters.slice(1)).ttm[0], "");
  assert.equal(book([], ["500"], "회사_2023Q1.xlsx")[0].kind, 1);
  assert.equal(book(["2025E"], ["123"]).length, 0);
  console.log("Multi-period checks passed");
}
{
  const [three, nine] = parseBook("테스트_2025년3분기누적.pdf", [
    {
      name: "2쪽",
      rows: [
        ["연결손익계산서"],
        ["단위:백만원"],
        ["3개월", "누적", "3개월", "누적"],
        ["매출액", "600", "1,000", "400", "900"],
        ["영업손실", "(20)", "(40)", "(25)", "(80)"],
      ],
    },
  ]);
  assert.equal(three.kind, 3);
  assert.equal(nine.kind, 6);
  assert.equal(three.v[1], "-0.2");
  assert.equal(nine.v[0], "10");
}
import {demo,evaluate,sample,reprice,peer,hints} from "./app/ipo.ts"
{
 const d=demo(),r=evaluate(d,sample,"2026-12-23")
 assert.equal(r.original,20)
 assert.equal(r.filed,20000)
 assert.equal(r.implied,15000)
 assert.equal(r.value,16200)
 assert.equal(r.market.all.length,10)
 assert.equal(r.market.close.toFixed(1),"25.3")
 assert.equal(evaluate(d,sample,"2027-06-01").w,0)
 assert.equal(reprice({...peer(),base:"100",now:"80",debt:"100",multiple:"10"},true),9)
 assert.equal(hints([{page:"1",text:"확정 공모가액 12,000원 적용 PER 17배"}]).length,2)
 console.log("IPO tests passed")
}
