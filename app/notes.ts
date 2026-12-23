import type { Word } from "./evidence.ts";
export const topics = [
  [
    "특수관계자 거래",
    /특수관계자/,
    "관계사별 매출·매입, 미회수 잔액과 정상 가격에 대한 근거를 요청합니다.",
  ],
  [
    "우발채무·약정",
    /우발채무|우발상황|우발부채|우발자산|약정사항/,
    "미인식 의무의 한도, 발생 요건 및 예상 현금 유출 일정을 확인해 주세요.",
  ],
  [
    "지급보증",
    /지급보증|채무보증|이행보증/,
    "제공한 보증과 제공받은 보증을 구분한 만기별 잔액표를 요청합니다.",
  ],
  [
    "소송·분쟁",
    /소송|피고|계류중인사건/,
    "청구 금액, 소송 진행 상황과 충당부채 반영 여부를 확인해 주세요.",
  ],
  [
    "담보 제공",
    /담보로제공|담보제공|제공한담보/,
    "담보권 순위와 자산 처분 제한, 관련 차입금 잔액을 확인해 주세요.",
  ],
  [
    "개발비",
    /개발비|개발원가/,
    "연구비와 개발비의 구분 기준, 자산화 내역 및 손상 검토 자료를 요청합니다.",
  ],
  [
    "대손·신용손실",
    /대손충당금|기대신용손실|손실충당금/,
    "채권 연령별 부도율과 대손충당금 설정률의 변동 근거를 요청합니다.",
  ],
  [
    "계속기업",
    /계속기업/,
    "계속기업 관련 불확실성 기재 여부와 향후 자금조달 계획을 확인해 주세요.",
  ],
] as const;
export type Hit = { topic: number; page: number; excerpt: string };
export function findNotes(pages: Word[][], basis: string) {
  let started = false,
    ended = false;
  const found: (Hit & { score: number })[][] = topics.map(() => []);
  for (const [j, p] of pages.entries()) {
    if (j < 4 || ended) continue;
    const byY = new Map<number, Word[]>();
    for (const w of p) {
      const k = Math.round(w[1]);
      const line = byY.get(k) || [];
      line.push(w);
      byY.set(k, line);
    }
    const lines = [...byY]
      .sort((a, b) => b[0] - a[0])
      .map(([, l]) =>
        l
          .sort((a, b) => a[0] - b[0])
          .map((w) => w[2])
          .join(" ")
          .trim(),
      )
      .filter((x) => !x.includes("전자공시시스템"));
    for (const [i, line] of lines.entries()) {
      const t = line.replace(/\s/g, "");
      if (!started) {
        if (t === (basis === "연결" ? "3.연결재무제표주석" : "5.재무제표주석"))
          started = true;
        continue;
      }
      if (
        /^(4\.재무제표|4-1\.재무상태표|5\.재무제표주석|6\.배당에관한사항|IV\.이사.*)$/.test(
          t,
        )
      ) {
        ended = true;
        break;
      }
      topics.forEach(([, re], topic) => {
        const at = t.search(re);
        if (at < 0) return;
        const heading = /^\d{1,2}\./.test(t) && t.length < 45;
        const score =
          (heading ? 8 : 0) +
          (/당기말|보고기간|제공한|받은|피고|계류/.test(t) ? 4 : 0) +
          (line.length > 22 ? 2 : 0);
        const text = [line, lines[i + 1]].filter(Boolean).join("  ·  ");
        const pos = line.search(re);
        const excerpt = text.slice(
          Math.max(0, pos - 45),
          Math.max(0, pos - 45) + 185,
        );
        const hit = { topic, page: j + 1, excerpt, score };
        const old = found[topic].find((x) => x.page === j + 1);
        if (!old) found[topic].push(hit);
        else if (score > old.score) Object.assign(old, hit);
      });
    }
  }
  return started
    ? found.flatMap((a) =>
        a
          .sort((x, y) => y.score - x.score)
          .slice(0, 3)
          .map(({ score, ...rest }) => rest),
      )
    : undefined;
}
export function validHits(v: Hit[]) {
  return (
    Array.isArray(v) &&
    v.length <= 24 &&
    v.every(
      (h) =>
        h &&
        Number.isInteger(h.topic) &&
        !!topics[h.topic] &&
        Number.isInteger(h.page) &&
        h.page > 0 &&
        h.page <= 600 &&
        typeof h.excerpt === "string" &&
        h.excerpt.length <= 185,
    )
  );
}
