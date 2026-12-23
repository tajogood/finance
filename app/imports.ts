import { extract, type Word, type Evidence } from "./evidence.ts";
import { unzipSync, strFromU8 } from "fflate";
export type Sheet = { name: string; rows: string[][]; evidence?: Evidence };
function xml(buf: Uint8Array) {
  const doc = new DOMParser().parseFromString(
    strFromU8(buf),
    "application/xml",
  );
  if (doc.querySelector("parsererror"))
    throw Error("문서 구조를 해석하지 못했습니다.");
  return doc;
}
export function unzip(bytes: Uint8Array, dart = false) {
  let size = 0;
  return unzipSync(bytes, {
    filter: (f) => {
      if (
        !(
          dart
            ? /CORPCODE\.xml$/i
            : /^xl\/(workbook\.xml|_rels\/workbook.xml.rels|sharedStrings.xml|worksheets\/sheet\d+.xml)$/
        ).test(f.name)
      )
        return false;
      size += f.originalSize;
      if (size > 80000000) throw Error("압축 해제 크기가 80MB를 넘습니다.");
      return true;
    },
  });
}
export async function sheets(
  file: File,
  progress?: (text: string) => void,
): Promise<Sheet[]> {
  if (file.size > 20000000) throw Error("20MB 이하의 파일을 사용하세요.");
  const a = new Uint8Array(await file.arrayBuffer());
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
    const doc = await pdf.getDocument({ data: a, isEvalSupported: false })
      .promise;
    const out: Sheet[] = [];
    const pages: Word[][] = [];
    try {
      for (let i = 1; i <= Math.min(doc.numPages, 600); i++) {
        if (i === 1 || i % 10 === 0)
          progress?.(i + " / " + Math.min(600, doc.numPages) + "쪽 분석 중");
        const items: Word[] = [];
        pages.push(items);
        const page = await doc.getPage(i),
          lines = new Map<number, { x: number; s: string }[]>();
        for (const t of (await page.getTextContent()).items) {
          if (!("str" in t) || !t.str.trim()) continue;
          items.push([t.transform[4], t.transform[5], t.str.trim()]);
          const y = Math.round(t.transform[5] / 4),
            row = lines.get(y) || [];
          row.push({ x: t.transform[4], s: t.str });
          lines.set(y, row);
        }
        const rows = Array.from(lines.values(), (l) =>
          l.sort((a, b) => a.x - b.x).flatMap((t) => t.s.trim().split(/\s+/)),
        );
        page.cleanup();
        out.push({ name: i + "쪽", rows });
      }
    } finally {
      await doc.destroy();
    }
    if (!pages.some((p) => p.length))
      throw Error("텍스트가 없는 문서입니다. 스캔본은 지원하지 않습니다.");
    const recognized = extract(pages);
    return [
      ...recognized.map((evidence) => ({
        name: evidence.year + "년 " + evidence.basis + " 재무제표",
        rows: [],
        evidence,
      })),
      ...out,
    ];
  }
  if (!/\.xlsx$/i.test(file.name))
    throw Error("XLSX 또는 텍스트 PDF를 선택하세요.");
  const files = unzip(a),
    strings = files["xl/sharedStrings.xml"]
      ? Array.from(
          xml(files["xl/sharedStrings.xml"]).querySelectorAll("si"),
          (x) => x.textContent || "",
        )
      : [];
  const rels = new Map(
    Array.from(
      xml(files["xl/_rels/workbook.xml.rels"]).querySelectorAll("Relationship"),
      (e) => [e.getAttribute("Id"), e.getAttribute("Target")],
    ),
  );
  const out: Sheet[] = [];
  for (const sheet of xml(files["xl/workbook.xml"]).querySelectorAll("sheet")) {
    const target = rels.get(sheet.getAttribute("r:id")) || "";
    const data =
      files[target.startsWith("/") ? target.slice(1) : "xl/" + target];
    if (!data) continue;
    const rows: string[][] = [];
    for (const row of xml(data).querySelectorAll("row")) {
      const line: string[] = [];
      for (const c of row.querySelectorAll("c")) {
        const ref = (c.getAttribute("r") || "").replace(/[^A-Z]/g, "");
        const col = Array.from(ref).reduce(
          (n, k) => 26 * n + k.charCodeAt(0) - 64,
          0,
        );
        if (col > 512) continue;
        if (col) while (line.length < col - 1) line.push("");

        const v = c.querySelector("v")?.textContent || "";
        line.push(
          c.getAttribute("t") === "s"
            ? strings[+v] || ""
            : c.getAttribute("t") === "inlineStr"
              ? c.textContent || ""
              : v,
        );
      }
      if (line.some((x) => x.trim())) rows.push(line);
    }
    out.push({ name: sheet.getAttribute("name") || "시트", rows });
  }
  return out;
}
export const names = ["매출액", "영업이익", "현금 및 현금성 자산", "유형자산"];
export function detect(
  rows: string[][],
  reverse: boolean,
  unit: number,
  year?: number,
  column = -1,
) {
  const results = [
    "매출액|영업수익|매출|수익매출액|revenue|sales",
    "영업이익|영업손익|영업이익손실|영업손실|ebit|operatingincome",
    "현금및현금성자산|cashandcashequivalents",
    "유형자산|ppe",
  ].map((pattern) => {
    let dates: number[] = [];
    for (const row of rows) {
      const header = row.map((x) =>
        /^['’]\d{2}$/.test(x)
          ? 2000 + Number(x.slice(1))
          : +(
              String(x)
                .trim()
                .match(
                  /^(?:FY)?((?:19|20)\d\d)(?:[AEF년]|[.\/-]\d{1,2}[.\/-]\d{1,2})?$/i,
                )?.[1] || 0
            ),
      );
      if (
        header.some(Boolean) &&
        !row.some((x) =>
          /매출|영업|유형자산|현금|revenue|sales|ebit/i.test(x),
        ) &&
        (header.filter(Boolean).length >= 2 ||
          row[0] === "" ||
          row.some((x) => /연도|계정|과목|항목|FY|^20\d\d[년AEF]/i.test(x)))
      ) {
        const seen = new Set<number>(),
          repeated = new Set<number>();
        for (const y of header) {
          if (seen.has(y)) repeated.add(y);
          seen.add(y);
        }
        dates = header.map((y, i) =>
          /[EF]$/i.test(row[i].trim()) || repeated.has(y) ? 0 : y,
        );
      }
      for (let i = 0; i < Math.min(row.length, 7); i++) {
        const label = row
          .slice(0, i + 1)
          .join("")
          .toLowerCase()
          .replace(/[^가-힣a-z]/g, "")
          .replace(/^[ivx]+(?=[가-힣])/, "");
        if (!new RegExp("^(" + pattern + ")$").test(label)) continue;
        const convert = (s: string) =>
          amount(s || "", unit, label === "영업손실");
        if (column >= 0)
          return [-2, -1, 0].map((n) =>
            convert(row[column + (reverse ? -n : n)]),
          );
        if (year && dates.length) {
          const mapped = [year - 2, year - 1, year].map((y) =>
            convert(row[dates.indexOf(y)]),
          );
          if (mapped.some(Boolean)) return mapped;
          continue;
        }
        const numbers = row.slice(i + 1).map(convert);
        if (numbers.some(Boolean)) {
          const v = reverse ? numbers.slice(0, 3).reverse() : numbers.slice(-3);
          return [...Array(3 - v.length).fill(""), ...v] as string[];
        }
      }
    }
    return ["", "", ""];
  });
  return results;
}

export function amount(raw: string, scale: number, loss = false) {
  const s = raw
    .trim()
    .replace(/[−–]/g, "-")
    .replace(/^[△▲]\s*/, "-")
    .replace(/^₩/, "")
    .replace(/^\((.+)\)$/, "-$1");
  const m = s.match(
    /^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(억원?|백만원|만원|천원|원)?$/,
  );
  if (!m) return "";
  const factor: Record<string, number> = {
    억: 1,
    억원: 1,
    백만원: 0.01,
    만원: 0.0001,
    천원: 0.00001,
    원: 1e-8,
  };
  const n = Number(m[1].replaceAll(",", "")) * (factor[m[2]] ?? scale);
  return Number.isFinite(n)
    ? String(+(loss ? -Math.abs(n) : n).toFixed(8))
    : "";
}
export function clipboard(text: string) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((x) => x.trim());
  if (lines.length > 500 || text.length > 60000)
    throw Error("500행, 6만 자 이하로 나눠 주세요.");
  let rows = lines.map((l) =>
    l.includes("\t")
      ? l.split("\t").map((x) => x.trim())
      : l
          .trim()
          .replace(/\s*[:：]\s*/, " ")
          .split(/\s+/),
  );
  const scales: Record<string, number> = {
    억원: 1,
    백만원: 0.01,
    만원: 0.0001,
    천원: 0.00001,
    원: 1e-8,
  };
  const units = [
    ...new Set(
      Array.from(
        text.matchAll(/단위\s*[:：]?\s*(억원|백만원|만원|천원|원)/g),
        (m) => m[1],
      ),
    ),
  ];
  if (units.length > 1)
    throw Error("단위가 섞여 있습니다. 단위별로 나눠 주세요.");
  const vertical = rows.findIndex(
    (r) =>
      /^(연도|년도|회계연도|year|구분|항목)$/i.test(r[0]) &&
      r.slice(1).some((x) => /매출|영업|revenue|sales/i.test(x)),
  );
  if (vertical >= 0) {
    const block = rows.slice(vertical);
    if (
      block
        .slice(1)
        .some(
          (r) =>
            !/^(FY)?20\d\d[년AEF]?$/i.test(r[0]) ||
            r.length !== block[0].length,
        )
    )
      throw Error("연도별 행의 열 개수와 연도 표기를 확인하세요.");
    rows = block[0].map((_, i) => block.map((r) => r[i]));
  }
  const header = rows.find(
    (r) =>
      !r.some((x) => /매출|영업|현금|유형자산/.test(x)) &&
      r.some((x) => /^(FY)?20\d\d[년AEF]?$/i.test(x)),
  );
  if (
    header &&
    /^(FY)?20\d\d[년AEF]?$/i.test(header[0]) &&
    rows.some((r) => r.length === header.length + 1 && /매출|영업/.test(r[0]))
  )
    header.unshift("항목");
  if (rows.some((r) => r.some((x) => /분기|반기|[1-4]Q|Q[1-4]/i.test(x))))
    throw Error("연간 실적만 붙여넣어 주세요. 분기·반기 열은 제외하세요.");
  if (
    rows.some((r) => r.some((x) => /추정|예상|전망|^20\d\d\([EF]\)$/i.test(x)))
  )
    throw Error("추정치는 2026E처럼 표시하거나 제외해 주세요.");
  if (
    rows.some((r) => r.some((x) => x.includes("연결"))) &&
    rows.some((r) => r.some((x) => x.includes("별도")))
  )
    throw Error("연결과 별도 중 한 기준만 복사하세요.");
  return { rows, scale: scales[units[0]] ?? 1 };
}
