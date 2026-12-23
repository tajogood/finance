import { zipSync, strToU8 } from "fflate";
import { fields, forecast, valid, type Model } from "./model.ts";
import { quality, blankQuality } from "./quality.ts";
import { inspect } from "./deal.ts";
import { topics } from "./notes.ts";
type Cell = string | number | { formula: string; value: number | null } | null;
type Rows = Cell[][];
const xml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
const f = (formula: string, value: number | null) => ({ formula, value });
const col = (i: number): string =>
  (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + i % 26);
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
function sheet(rows: Rows, widths: number[]) {
  return (
    '<worksheet xmlns="' +
    main +
    '"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" state="frozen"/></sheetView></sheetViews><cols>' +
    widths
      .map(
        (w, j) =>
          '<col min="' +
          (j + 1) +
          '" max="' +
          (j + 1) +
          '" width="' +
          w +
          '" customWidth="1"/>',
      )
      .join("") +
    "</cols><sheetData>" +
    rows
      .map(
        (row, i) =>
          '<row r="' +
          (i + 1) +
          '" ht="' +
          (i === 0
            ? 34
            : Math.max(
                26,
                ...row.map((v, j) =>
                  typeof v === "string"
                    ? Math.min(400, Math.ceil((v.length * 2) / widths[j]) * 18)
                    : 0,
                ),
              )) +
          '" customHeight="1">' +
          row
            .map((v, j) => {
              if (v === null) return "";
              const tag = '<c r="' + col(j) + (i + 1) + '" ';
              if (typeof v === "string")
                return (
                  tag +
                  's="' +
                  (i === 0 ? 1 : 0) +
                  '" t="inlineStr"><is><t xml:space="preserve">' +
                  xml(v) +
                  "</t></is></c>"
                );
              if (typeof v === "number")
                return tag + 's="2"><v>' + v + "</v></c>";
              return (
                tag +
                's="3"' +
                (v.value === null ? ' t="str"' : "") +
                "><f>" +
                xml(v.formula) +
                "</f><v>" +
                (v.value ?? "") +
                "</v></c>"
              );
            })
            .join("") +
          "</row>",
      )
      .join("") +
    "</sheetData></worksheet>"
  );
}
export function workbook(d: Model) {
  if (!valid(d)) throw Error("입력값을 확인하세요.");
  const t = forecast(d),
    q = d.quality || blankQuality(),
    k = quality(d),
    yr = t.years.map((_, i) => d.year + i + 1 + "E");
  const assumptions: Rows = [
    ["Larix · 가정", ...yr],
    ...fields.map((x, i) => [x + " (%)", ...d.params[i].map(Number)]),
    ["기준 매출 (억)", +d.history[0][2]],
    ["기준 영업이익", +d.history[1][2]],
    ["보유 현금", +d.cash],
    ["이자부채", +d.debt],
    ["할인율 (%)", +d.rate],
    ["영구 성장률 (%)", +d.g],
    [
      "기초 운전자본",
      d.openingWC
        ? +d.openingWC
        : f("B8*B7/100", (+d.history[0][2] * +d.params[5][0]) / 100),
    ],
    ["제시가", d.ask ? +d.ask : null],
    ["기업", d.name],
    ["기준연도", String(d.year)],
    ["표기", "파랑 입력값", "초록 계산값", "단위 억원", "비율 10 = 10%"],
    ["매출·영업이익", d.plan ? "수식 모델 결과 고정" : "성장률·마진 연동"],
    ["주의", "할인율 > 영구 성장률"],
  ];
  const df: Rows = [["DCF · 억원", ...yr]];
  const names = [
    "매출",
    "영업이익",
    "법인세",
    "감가상각",
    "설비투자",
    "운전자본 증감",
    "잉여현금흐름",
    "현재가치",
  ];
  names.forEach((name, i) =>
    df.push([
      name,
      ...t.years.map((y, j) => {
        const c = col(j + 1),
          p = col(j),
          base = j === 0 ? "Assumptions!B8" : p + "2",
          wc = j === 0 ? "Assumptions!B14" : p + "2*Assumptions!" + p + "7/100";
        const values = [
          y.rev,
          y.op,
          y.taxes,
          y.dep,
          y.capex,
          y.delta,
          y.fcf,
          y.pv,
        ];
        if (d.plan && i < 2) return values[i];
        return f(
          [
            base + "*(1+Assumptions!" + c + "2/100)",
            c + "2*Assumptions!" + c + "3/100",
            "MAX(0," + c + "3)*Assumptions!" + c + "4/100",
            c + "2*Assumptions!" + c + "5/100",
            c + "2*Assumptions!" + c + "6/100",
            c + "2*Assumptions!" + c + "7/100-" + wc,
            c + "3-" + c + "4+" + c + "5-" + c + "6-" + c + "7",
            c + "8/(1+Assumptions!B12/100)^" + (j + 1),
          ][i],
          values[i],
        );
      }),
    ]),
  );
  df.push(
    ["5년 현재가치", f("SUM(B9:F9)", t.pv)],
    [
      "잔존가치 현재가치",
      f(
        "IF(Assumptions!B12<=Assumptions!B13,NA(),F8*(1+Assumptions!B13/100)/((Assumptions!B12-Assumptions!B13)/100)/(1+Assumptions!B12/100)^5)",
        t.tv,
      ),
    ],
    ["영업가치", f("B10+B11", t.ev)],
    ["지분가치", f("B12+Assumptions!B10-Assumptions!B11", t.equity)],
    [
      "제시가 대비 차액",
      f(
        'IF(ISNUMBER(Assumptions!B15),B13-Assumptions!B15,"")',
        d.ask ? t.equity - +d.ask : null,
      ),
    ],
  );
  const qs: Rows = [
    ["이익의 질", "금액 (억원)", "구분", "확인", "근거", "조정 효과"],
  ];
  for (let i = 0; i < 12; i++) {
    const a = q.items[i],
      r = i + 2;
    qs.push([
      a?.title || "",
      a?.amount ? +a.amount : null,
      a?.gain ? "수익" : "비용",
      a?.verified ? "예" : "아니오",
      a?.proof || "",
      f(
        "IF(AND(LEN(TRIM(A" +
          r +
          "))>0,LEN(TRIM(E" +
          r +
          "))>0,D" +
          r +
          '="예",B' +
          r +
          ">0),IF(C" +
          r +
          '="수익",-B' +
          r +
          ",IF(C" +
          r +
          '="비용",B' +
          r +
          ",0)),0)",
        k.impact[i] || 0,
      ),
    ]);
  }
  qs.push(
    ["조정 영업이익", f("Assumptions!B9+SUM(F2:F13)", k.op)],
    ["감가·무형자산 상각", q.da ? +q.da : null],
    ["정상화 EBITDA", f('IF(ISNUMBER(B15),B14+B15,"")', k.adjusted)],
    ["평가 배수", q.multiple ? +q.multiple : null],
    [
      "지분가치",
      f(
        'IF(AND(ISNUMBER(B16),B16>0,B17>0),B16*B17+Assumptions!B10-Assumptions!B11,"")',
        k.equity,
      ),
    ],
    ["가정 근거", null, null, null, q.basis],
  );
  const src: Rows = [
    ["원본 실적 (억)", ...[-2, -1, 0].map((i) => String(d.year + i)), "출처"],
    ...(d.evidence?.facts || []).map((a) => [
      a.name,
      ...a.values.map((v) => (v ? +v : null)),
      a.page ? "PDF " + a.page + "쪽" : d.evidence?.basis || "입력",
    ]),
    ...d.history.map((a, i) => [
      i ? "모델 영업이익" : "모델 매출",
      ...a.map((v) => (v ? +v : null)),
      "내보낼 때의 값",
    ]),
  ];
  const audit: Rows = [
    ["실사 시점 기록", "점검 결과", "근거", "질문 및 답변"],
    ...inspect(d).map((x) => [
      x.title,
      x.flag === null ? "자료 부족" : x.flag ? "점검" : "기준 내",
      x.detail + " · " + x.source,
      x.question + " " + (d.answers?.[x.id] || ""),
    ]),
    ...(d.evidence?.notes || []).map((h) => [
      topics[h.topic][0],
      d.evidence?.basis + " " + h.page + "쪽",
      h.excerpt,
      topics[h.topic][2],
    ]),
  ];
  const tables = [
    sheet(assumptions, [29, 24, 19, 19, 19, 19]),
    sheet(df, [28, 19, 19, 19, 19, 19]),
    sheet(qs, [30, 19, 14, 14, 50, 18]),
    sheet(src, [33, 22, 22, 22, 26]),
    sheet(audit, [28, 18, 62, 70]),
  ];
  const names2 = ["Assumptions", "DCF", "QoE", "History", "Review"];
  return pack(tables, names2);
}
export function screenBook(groups: (string | number)[][][]) {
  const tables = groups.map((rows,i) => {
    const width = rows.reduce((n,row) => Math.max(n,row.length),1);
    return sheet(rows, Array.from({length:width},(_,j) => i === 0 ? 98 : j ? 21 : 36));
  });
  return pack(tables, groups.map((_,i) => i ? "표 " + i : "분석 자료"));
}
function pack(tables: string[], names2: string[]) {
  const out: Record<string, Uint8Array> = {};
  const put = (path: string, s: string) => {
    out[path] = strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s,
    );
  };
  const content =
    "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  put(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      [
        "workbook",
        "styles",
        ...tables.map((_, i) => "worksheets/sheet" + (i + 1)),
      ]
        .map(
          (p, i) =>
            '<Override PartName="/xl/' +
            p +
            '.xml" ContentType="' +
            content +
            (i === 0 ? "sheet.main" : i === 1 ? "styles" : "worksheet") +
            '+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  put(
    "_rels/.rels",
    '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  );
  put(
    "xl/workbook.xml",
    '<workbook xmlns="' +
      main +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      names2
        .map(
          (v, i) =>
            '<sheet name="' +
            v +
            '" sheetId="' +
            (i + 1) +
            '" r:id="rId' +
            (i + 1) +
            '"/>',
        )
        .join("") +
      '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
  );
  put(
    "xl/_rels/workbook.xml.rels",
    '<Relationships xmlns="' +
      pkg +
      '">' +
      [...tables, ""]
        .map(
          (_, i) =>
            '<Relationship Id="rId' +
            (i + 1) +
            '" Type="' +
            rel +
            (i === tables.length
              ? '/styles" Target="styles'
              : '/worksheet" Target="worksheets/sheet' + (i + 1)) +
            '.xml"/>',
        )
        .join("") +
      "</Relationships>",
  );
  put(
    "xl/styles.xml",
    '<styleSheet xmlns="' +
      main +
      '"><fonts count="4">' +
      ["203352", "FFFFFF", "2255D1", "007764"]
        .map(
          (c, i) =>
            "<font>" +
            (i === 1 ? "<b/>" : "") +
            '<sz val="11"/><color rgb="FF' +
            c +
            '"/><name val="Malgun Gothic"/></font>',
        )
        .join("") +
      '</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF153764"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">' +
      [0, 1, 2, 3]
        .map(
          (i) =>
            '<xf numFmtId="' +
            (i > 1 ? 4 : 0) +
            '" fontId="' +
            i +
            '" fillId="' +
            (i === 1 ? 2 : 0) +
            '" borderId="0" xfId="0" applyAlignment="1" applyNumberFormat="1" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>',
        )
        .join("") +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  );
  tables.forEach((v, i) => put("xl/worksheets/sheet" + (i + 1) + ".xml", v));
  return zipSync(out);
}
