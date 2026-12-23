"use client";
import { useEffect, useState } from "react";
import { annual, original, type Archive } from "./annual";
import { connect } from "./ImportPanel";
import { accountFacts, valueAt } from "./evidence";
import { initial, type Model } from "./model";
import { number as n, percent } from "./analysis";
type Metrics = {
  raw?: Archive[string];
  receipt?: string;
  sales?: number;
  op?: number;
  prior?: number;
  debt?: number;
  equity?: number;
};
type Company = {
  code: string;
  name: string;
  industry: string;
  stock: string;
  CFS?: Metrics;
  OFS?: Metrics;
};
type State = {
  count: number;
  listed: number;
  done: number;
  total: number;
  rows: Company[];
};
type Item = {
  code: string;
  name: string;
  seen: number;
  updated: number;
  news: { date: string; id: string; title: string; first: number }[];
};
async function api(action: string, other: object = {}) {
  const res = await fetch("/api/market", {
    method: "POST",
    headers: { "X-Larix": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...other }),
  });
  const j = (await res.json()) as State & {
    error?: string;
    items: Item[];
    failed: number;
  };
  if (!res.ok) throw Error(j.error || "로그인 후 다시 시도하세요.");
  return j;
}
function metrics(a: Metrics = {}) {
  const sales = a.sales ?? NaN;
  return {
    sales,
    margin: sales > 0 ? ((a.op ?? NaN) / sales) * 100 : NaN,
    growth: (a.prior ?? 0) > 0 ? (sales / a.prior! - 1) * 100 : NaN,
    leverage: (a.equity ?? 0) > 0 ? ((a.debt ?? NaN) / a.equity!) * 100 : NaN,
  };
}
function median(values: number[]) {
  const a = values.filter(Number.isFinite).sort((a, b) => a - b);
  return a.length
    ? (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
    : NaN;
}
const normalize = (v: string) =>
  v.replace(/주식회사|\(주\)|\s/g, "").toLowerCase();
export default function Market({
  d,
  onModel,
  watch = false,
}: {
  d: Model;
  onModel: (d: Model) => void;
  watch?: boolean;
}) {
  const [data, set] = useState<State>(),
    [year, Y] = useState(
      String([2023, 2024, 2025].includes(d.year) ? d.year : 2025),
    ),
    [basis, B] = useState<"CFS" | "OFS">(
      d.evidence?.basis === "별도" ? "OFS" : "CFS",
    ),
    [industry, I] = useState(""),
    [query, Q] = useState(""),
    [margin, M] = useState(""),
    [growth, G] = useState(""),
    [sales, S] = useState(""),
    [items, W] = useState<Item[]>([]),
    [idx, P] = useState(0),
    [message, msg] = useState(""),
    [busy, wait] = useState(false);
  const [selected, pick] = useState("");
  const company = data?.rows.find(
    (x) =>
      x.code === (selected || d.evidence?.code) ||
      (!selected &&
        !d.evidence?.code &&
        normalize(x.name) === normalize(d.name)),
  );
  async function run(fn: () => Promise<void>) {
    wait(true);
    msg("");
    try {
      await fn();
    } catch (e) {
      msg((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function list(action = "watch", code = "", name = "") {
    W((await api(action, { code, name })).items);
  }
  async function loadYear() {
    const [j, stock] = await Promise.all([
      api("market", { year }),
      fetch("/" + year + basis + ".json").then(async (r) => {
        if (!r.ok) throw Error("연간 자료 로드 실패");
        return (await r.json()) as Archive;
      }),
    ]);
    return {
      ...j,
      rows: j.rows
        .map((x) => {
          const raw = stock[x.code];
          if (!raw || x.stock !== raw[0]) return x;
          const a = annual(raw);
          return {
            ...x,
            [basis]:
              a.sales != null && a.op != null
                ? a
                : x[basis]?.sales != null
                  ? x[basis]
                  : a,
          };
        })
        .sort(
          (x, y) =>
            (y[basis]?.sales ?? -Infinity) - (x[basis]?.sales ?? -Infinity),
        ),
    };
  }
  useEffect(() => {
    let live = true;
    run(async () => {
      if (watch) {
        await list();
        return;
      }
      const j = await loadYear();
      if (live) {
        set(j);
        P(0);
        I(
          j.rows.find(
            (x: Company) =>
              x.code === d.evidence?.code ||
              normalize(x.name) === normalize(d.name),
          )?.industry || "",
        );
      }
      await list();
    });
    return () => {
      live = false;
    };
  }, [watch, year, basis]);
  async function open(c: Company) {
    const raw = c[basis]?.raw;
    const { rows } =
      raw && raw[2][0] && raw[2][1]
        ? { rows: [] }
        : ((await (
            await connect({ kind: "accounts", code: c.code, year, basis })
          ).json()) as { rows: string[][] });
    const evidence =
      raw && raw[2][0] && raw[2][1]
        ? original(raw, c.code, c.name, +year, basis)
        : {
            ...accountFacts(
              rows,
              c.name,
              +year,
              basis === "CFS" ? "연결" : "별도",
            ),
            code: c.code,
          };
    const history = [0, 1].map((k) =>
      [0, 1, 2].map((j) => valueAt(evidence, k, j)),
    );
    if (!history[0][2] || !history[1][2])
      throw Error(
        "필수 계정이 없습니다. 다른 기준 또는 기업 정보의 원본 대조를 이용하세요.",
      );
    const a = initial(),
      m = (+history[1][2] / +history[0][2]) * 100,
      g = (Math.sqrt(+history[0][2] / +history[0][0]) - 1) * 100;
    if (m <= 100 && m >= -1000) a.params[1].fill(m.toFixed(3));
    if (g <= 1000 && g >= -100) a.params[0].fill(g.toFixed(3));
    onModel({
      ...a,
      name: c.name,
      year: +year,
      source:
        "DART · " +
        c.code +
        (raw && raw[2][0] && raw[2][1]
          ? " · DartLab 2026.06.19 · " + raw[1]
          : ""),
      evidence,
      history,
      cash: valueAt(evidence, 2) || "0",
      fixed: valueAt(evidence, 3),
    });
  }
  const group = (data?.rows || []).filter(
    (x) => !industry || x.industry === industry,
  );
  const filtered = group.filter((x) => {
    const v = metrics(x[basis]);
    return (
      normalize(x.name + x.stock + x.code).includes(normalize(query)) &&
      (!margin || v.margin >= +margin) &&
      (!growth || v.growth >= +growth) &&
      (!sales || v.sales >= +sales)
    );
  });
  const peers = company
    ? (data?.rows || []).filter(
        (x) =>
          x.code !== company.code &&
          x.industry === company.industry &&
          Number.isFinite(x[basis]?.sales),
      )
    : [];
  const anchor = metrics(company?.[basis]);
  const buttons = (c: Company) => (
    <div className="row">
      <button onClick={() => run(() => open(c))}>분석</button>
      <button
        onClick={() => {
          pick(c.code);
          I(c.industry);
          Q("");
          P(0);
        }}
      >
        비교
      </button>
      <button
        disabled={items.some((x) => x.code === c.code)}
        onClick={() => run(() => list("add", c.code, c.name))}
      >
        {items.some((x) => x.code === c.code) ? "추적 중" : "공시 추적"}
      </button>
    </div>
  );
  return (
    <section className="market">
      <fieldset disabled={busy}>
        <div className="line">
          <h2>{watch ? "관심기업 공시함" : "기업 발굴 · 업종 비교"}</h2>
          {watch ? (
            <button
              onClick={() =>
                run(async () => {
                  const j = await api("poll");
                  await list();
                  msg(
                    j.failed
                      ? j.failed + "개 조회 실패"
                      : "확인 완료 · 15분 이내 수집분 재사용",
                  );
                })
              }
            >
              공시 갱신
            </button>
          ) : (
            <button
              onClick={() => {
                const lines = [
                  [
                    "기업",
                    "종목코드",
                    "업종",
                    "연도",
                    "기준",
                    "매출(억)",
                    "성장률(%)",
                    "영업이익률(%)",
                    "부채비율(%)",
                  ],
                  ...filtered.map((x) => {
                    const v = metrics(x[basis]);
                    return [
                      x.name,
                      x.stock,
                      x.industry,
                      year,
                      basis,
                      ...[v.sales, v.growth, v.margin, v.leverage].map((a) =>
                        isFinite(a) ? a.toFixed(3) : "",
                      ),
                    ];
                  }),
                ];
                const link = document.createElement("a");
                link.href = URL.createObjectURL(
                  new Blob(
                    [
                      "\ufeff" +
                        lines
                          .map((r) =>
                            r
                              .map(
                                (x) =>
                                  '"' +
                                  x
                                    .replace(/^[=+@]/, "'$&")
                                    .replaceAll('"', '""') +
                                  '"',
                              )
                              .join(","),
                          )
                          .join("\r\n"),
                    ],
                    { type: "text/csv;charset=utf-8" },
                  ),
                );
                link.download = "Larix-" + year + "-" + basis + ".csv";
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 2000);
              }}
            >
              결과 CSV 저장
            </button>
          )}
        </div>
        {busy && <p>자료를 확인하고 있습니다…</p>}
        {message && <p role="status">{message}</p>}
        {watch ? (
          <>
            <p>
              최근 30일, 기업당 최신 100건 · 관심기업 등록 직후 기존 공시도
              미확인으로 표시됩니다.
            </p>
            {!items.length && (
              <p>기업 발굴에서 ‘공시 추적’을 눌러 관심기업을 등록하세요.</p>
            )}
            {items.map((x) => (
              <details key={x.code} open>
                <summary>
                  {x.name} · 미확인{" "}
                  {x.news.filter((v) => v.first > x.seen).length}건
                </summary>
                <div className="axis">
                  <small>
                    {x.updated
                      ? new Date(x.updated).toLocaleString("ko-KR") + " 확인"
                      : "수집 대기"}
                  </small>
                  <button onClick={() => run(() => list("seen", x.code))}>
                    모두 읽음
                  </button>
                  <button onClick={() => run(() => list("remove", x.code))}>
                    추적 해제
                  </button>
                </div>
                {x.news.map((v) => (
                  <a
                    key={v.id}
                    href={
                      "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" + v.id
                    }
                    rel="noreferrer"
                    target="_blank"
                  >
                    {v.first > x.seen ? "● " : ""}
                    {v.date}　{v.title}
                  </a>
                ))}
                {!x.news.length && <p>표시할 공시가 없습니다.</p>}
              </details>
            ))}
          </>
        ) : (
          <>
            <p>
              DART 전체 명부 {n(data?.count ?? NaN, 0)}개 · KRX 업종 매칭{" "}
              {n(data?.listed ?? NaN, 0)}개 · 매출 확인{" "}
              {n(
                data?.rows.filter((c) => Number.isFinite(c[basis]?.sales))
                  .length ?? NaN,
                0,
              )}
              개
            </p>
            <p>
              연간 실적은 DartLab 2026.06.19 공개본 우선 · 원화 기준 · 정정
              여부는 종목코드를 눌러 확인하세요. KRX 2026.12.22 상장사 기준 ·
              전체 명부 검색은 기업 정보의 DART 검색에서 가능합니다. 재무 미확인
              기업은 –로 표시합니다.{" "}
              <a href="/data-source.txt" target="_blank">
                출처와 가공 내역
              </a>
            </p>
            <div className="questions">
              {[
                ["매출 성장 20% 이상", "20", "", ""],
                ["영업이익률 15% 이상", "", "15", ""],
                ["매출 100억 이상 흑자 성장기업", "0.01", "0.01", "100"],
              ].map(([l, g, m, s]) => (
                <button
                  key={l}
                  onClick={() => {
                    G(g);
                    M(m);
                    S(s);
                    P(0);
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="filters">
              <label>
                기업명 · 종목코드
                <input
                  value={query}
                  onChange={(e) => {
                    Q(e.target.value);
                    P(0);
                  }}
                />
              </label>
              <label>
                업종
                <select
                  value={industry}
                  onChange={(e) => {
                    I(e.target.value);
                    P(0);
                  }}
                >
                  <option value="">전체</option>
                  {[...new Set(data?.rows.map((x) => x.industry))]
                    .sort()
                    .filter(Boolean)
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
              </label>
              <label>
                연도
                <select
                  value={year}
                  onChange={(e) => {
                    set(undefined);
                    Y(e.target.value);
                  }}
                >
                  {[2025, 2024, 2023].map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </select>
              </label>
              <label>
                기준
                <select
                  value={basis}
                  onChange={(e) => {
                    set(undefined);
                    B(e.target.value as "OFS" | "CFS");
                    P(0);
                  }}
                >
                  <option value="CFS">연결</option>
                  <option value="OFS">별도</option>
                </select>
              </label>
              {["매출 하한 (억)", "성장률 하한 (%)", "영업이익률 하한 (%)"].map(
                (x, i) => (
                  <label key={x}>
                    {x}
                    <input
                      type="number"
                      value={[sales, growth, margin][i]}
                      onChange={(e) => {
                        [S, G, M][i](e.target.value);
                        P(0);
                      }}
                    />
                  </label>
                ),
              )}
              <button
                onClick={() => {
                  I("");
                  Q("");
                  S("");
                  G("");
                  M("");
                  P(0);
                  pick("");
                }}
              >
                조건 초기화
              </button>
            </div>
            {company && (
              <div className="peer">
                <h3>
                  {company.name} · {company.industry} 비교
                </h3>
                <p>
                  당사 / 동일 업종 중앙값 · 당사를 제외한 매출 확인 기업{" "}
                  {peers.length}개 중 지표별 유효 표본 3개 이상
                </p>
                <div className="stats">
                  {(["sales", "growth", "margin", "leverage"] as const).map(
                    (key, i) => {
                      const a = peers
                        .map((x) => metrics(x[basis])[key])
                        .filter(Number.isFinite);
                      return (
                        <div key={key}>
                          {
                            [
                              "매출 (억)",
                              "성장률 (%)",
                              "영업이익률 (%)",
                              "부채비율 (%)",
                            ][i]
                          }{" "}
                          · {a.length}개
                          <b>
                            {n(anchor[key])} /{" "}
                            {a.length >= 3 ? n(median(a)) : "–"}
                          </b>
                        </div>
                      );
                    },
                  )}
                </div>
                {isFinite(anchor.sales) && (
                  <p>
                    매출 규모가 가까운 기업　
                    {peers
                      .sort(
                        (a, b) =>
                          Math.abs(metrics(a[basis]).sales - anchor.sales) -
                          Math.abs(metrics(b[basis]).sales - anchor.sales),
                      )
                      .slice(0, 5)
                      .map((x) => x.name)
                      .join(" · ") || "없음"}
                  </p>
                )}
              </div>
            )}
            <div className="axis">
              <strong>{filtered.length}개 검색 결과</strong>
              <button disabled={!idx} onClick={() => P(idx - 12)}>
                이전
              </button>
              <span>
                {idx + 1} – {Math.min(filtered.length, idx + 12)}
              </span>
              <button
                disabled={idx + 12 >= filtered.length}
                onClick={() => P(idx + 12)}
              >
                다음
              </button>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "기업",
                      "업종",
                      "매출 (억)",
                      "성장률 %",
                      "영업이익률 %",
                      "부채비율 %",
                      "작업",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(idx, idx + 12).map((x) => {
                    const a = metrics(x[basis]);
                    return (
                      <tr key={x.code}>
                        <td>
                          {x.name}
                          <small className="sub">
                            {x[basis]?.receipt ? (
                              <a
                                href={
                                  "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=" +
                                  x[basis]?.receipt
                                }
                                target="_blank"
                                rel="noreferrer"
                              >
                                {x.stock} · 공시
                              </a>
                            ) : (
                              x.stock
                            )}
                          </small>
                        </td>
                        <td>{x.industry}</td>
                        <td>{n(a.sales)}</td>
                        <td>{n(a.growth)}</td>
                        <td>{n(a.margin)}</td>
                        <td>{n(a.leverage)}</td>
                        <td>{buttons(x)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </fieldset>
    </section>
  );
}
