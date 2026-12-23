import { screenBook } from "./export";
import { useState } from "react";

function capture(title: string) {
  const src = document.querySelector("main > fieldset")!;
  const copy = src.cloneNode(true) as HTMLElement;
  const selector = "input,select,textarea";
  const fields = src.querySelectorAll(selector);
  copy.querySelectorAll(selector).forEach((node, i) => {
    const f = fields[i] as
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (["password", "file", "hidden"].includes(f.type)) return node.remove();
    const value =
      f instanceof HTMLSelectElement
        ? f.selectedOptions[0]?.text
        : f instanceof HTMLInputElement &&
            ["checkbox", "radio"].includes(f.type)
          ? f.checked
            ? "선택"
            : "미선택"
          : f.value;
    const span = document.createElement("span");
    span.textContent = " " + (value || "—") + " ";
    node.replaceWith(span);
  });
  copy
    .querySelectorAll(
      ":scope > .resumeBar,.welcome,.ipo > small,.ipo > details,.deskFilters,nav,.marketnav,.edittools,.launch,.toast,.intro,aside,.actions,[hidden],details:not([open]),svg,button:not(.link)",
    )
    .forEach((n) => n.remove());
  copy
    .querySelectorAll("button")
    .forEach((b) => b.replaceWith(b.textContent || ""));
  copy
    .querySelectorAll("small,b,strong,span")
    .forEach((n) => n.after(" "));
  const out = document.createElement("article");
  const h = document.createElement("h1");
  h.textContent = title;
  out.appendChild(h);
  const groups: (string | number)[][][] = [[[title]]];
  function visit(el: Element) {
    if (el instanceof HTMLTableElement) {
      const rows = Array.from(el.rows, (r) =>
        Array.from(r.cells, (c) => {
          const text = c.textContent?.trim() || "";
          return text.length < 16 &&
            !/종목코드|사업자번호/.test(
              el.rows[0]?.cells[c.cellIndex]?.textContent || "",
            ) &&
            /^-?(?:[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*|0)(?:\.\d+)?$/.test(text)
            ? Number(text.replaceAll(",", ""))
            : text;
        }),
      );
      if (!rows.length) return;
      while (rows.every((r) => r.length && r[r.length - 1] === "")) {
        rows.forEach((r) => r.pop());
        for (const r of Array.from(el.rows)) r.deleteCell(-1);
      }
      groups[0].push(["표 " + groups.length]);
      groups.push(rows);
      out.appendChild(el.cloneNode(true));
      return;
    }
    if (el.querySelector("table,h1,h2,h3,h4,p,section,div,li,details,label")) {
      for (const n of Array.from(el.childNodes)) {
        if (n instanceof Element) visit(n);
        else if (n.textContent?.trim()) line(n.textContent);
      }
    } else line(el.textContent || "", el.matches("h1,h2,h3,h4,summary"));
  }
  function line(value: string, heading = false) {
    const text = value.trim().replace(/\s+/g, " ");
    if (!text) return;
    const p = document.createElement(heading ? "h2" : "p");
    p.textContent = text;
    out.appendChild(p);
    for (const part of text.match(/.{1,600}/gu) || []) groups[0].push([part]);
  }
  visit(copy);
  return { groups, out };
}
export function ScreenExport({ title }: { title: string }) {
  const [error, setError] = useState(false);
  function run(pdf: boolean) {
    setError(false);
    try {
      const { groups, out } = capture(title);
      if (!pdf) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([new Uint8Array(screenBook(groups))], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
        );
        a.download = title.replace(/[^가-힣a-zA-Z0-9_-]/g, "_") + ".xlsx";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        return;
      }
      const frame = document.createElement("iframe");
      frame.style.cssText =
        "position:fixed;left:-200vw;width:1000px;height:800px;border:0";
      document.body.appendChild(frame);
      const doc = frame.contentDocument!;
      doc.title = title;
      const style = doc.createElement("style");
      style.textContent = `@page{size:A4 landscape;margin:14mm}body{font:11pt/1.45 sans-serif;color:#203352}h1{border-bottom:3px solid #3659df;padding-bottom:8px}h2{font-size:14pt;color:#2446a2;break-after:avoid}p{margin:4px 0}table{border-collapse:collapse;width:100%;margin:12px 0;font-size:9pt;table-layout:fixed}td,th{border:1px solid #cdd6e4;padding:4px}th{background:#e8efff}tr{break-inside:avoid}*{overflow-wrap:anywhere;white-space:normal!important;position:static!important}`;
      doc.head.appendChild(style);
      doc.body.appendChild(out);
      const win = frame.contentWindow!;
      win.onafterprint = () => setTimeout(() => frame.remove(), 500);
      win.print();
    } catch {
      setError(true);
    }
  }
  return (
    <div className="screenExport">
      <button onClick={() => run(false)}>엑셀 저장</button>
      <button onClick={() => run(true)}>PDF 저장</button>
      {error && (
        <small role="status">
          자료를 내보내지 못했습니다. 다시 시도해 주세요.
        </small>
      )}
    </div>
  );
}
