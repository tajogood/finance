import { ScreenExport } from "./ScreenExport";
import {fetch as localFetch} from "./guest"
"use client";
import { recent, useResume, type Revision } from "./resume";
import Compare from "./Compare";
import { Ask, Studio } from "./Studio";
import Market from "./Market";
import {StorageBar} from "./StorageBar";
import Ipo from "./Ipo";
import { Decision, Earnings, Excel } from "./Decision";
import { practice } from "./evidence";
import { Acquisition, Diligence, Peers } from "./Investment";
import { inspect } from "./deal";
import { Desk, Review, Scenarios, Snapshot } from "./Research";
import { Teams, type Team } from "./Teams";
import { Report, Statements, Drivers } from "./Modules";
import { amount } from "./imports";
import ImportPanel from "./ImportPanel";
import {
  FileText,
  Sheet,
  ScanSearch,
  NotebookPen,
  Scale,
  Landmark,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  FolderOpen,
  Plus,
  Building2,
  SlidersHorizontal,
  ChartNoAxesCombined,
  Coins,
  Save,
  BookOpen,
  Download,
  Copy,
  Table2,
  Check,
  Layers,
  BriefcaseBusiness,
  X,
  FileSpreadsheet,
  Search,
  CloudCheck,
} from "lucide-react";
import {
  statements,
  initial,
  industries,
  forecast,
  fields,
  valid,
  type Model,
} from "./model";
type Entry = { id: string; version: number; updated: number; data: Model };
const fmt = (x: number) =>
  Number.isFinite(x)
    ? x.toLocaleString("ko-KR", { maximumFractionDigits: 2 })
    : "–";
const tabs = [
  "기업 정보",
  "재무 추정",
  "통합 재무제표",
  "가치평가",
  "인수·수익률",
  "재무 포렌식",
  "AI 투자심사보고서",
];
const icons = [
  Building2,
  SlidersHorizontal,
  Sheet,
  ChartNoAxesCombined,
  Coins,
  BriefcaseBusiness,
  FileText,
];
const labels = [
  "매출액",
  "영업이익",
  "영업 세금",
  "감가상각비",
  "설비투자",
  "순운전자본 증가",
  "잉여현금흐름",
  "할인 현재가치",
];
const hints = [
  "전년 매출 대비 증가율",
  "매출 중 영업이익 비중",
  "양의 영업이익에 적용",
  "매출 대비 감가상각비",
  "매출 대비 설비투자액",
  "매출 대비 순운전자본",
];
function Art() {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 148" width="100%">
      <defs>
        <pattern id="grid" width="26" height="18" patternUnits="userSpaceOnUse">
          <path
            d="M0 9L13 0L26 9L13 18Z"
            fill="none"
            stroke="#aecfff"
            opacity=".18"
          />
        </pattern>
      </defs>
      <rect width="320" height="148" fill="url(#grid)" />
      {[20, 42, 63, 100].map((h, j) => (
        <g
          key={j}
          transform={"translate(" + (44 + j * 60) + " " + (121 - h) + ")"}
        >
          <path
            d={"M0 0l24 12v" + h + "l-24 -12Z"}
            fill={j === 3 ? "#56dfcf" : "#719cff"}
          />
          <path
            d={"M24 12l24 -12v" + h + "l-24 12Z"}
            fill={j === 3 ? "#23aba7" : "#4164d3"}
          />
          <path
            d="M0 0l24 -12l24 12l-24 12Z"
            fill={j === 3 ? "#b5fff5" : "#bbcfff"}
          />
        </g>
      ))}
      <path
        d="M21 77L87 38L138 50L201 9"
        fill="none"
        stroke="#94f5ef"
        strokeWidth="2.5"
      />
      {[
        [21, 77],
        [87, 38],
        [138, 50],
        [201, 9],
      ].map(([x, y]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="4"
          fill="white"
          stroke="#39d1be"
          strokeWidth="2"
        />
      ))}
    </svg>
  );
}
export default function Page() {
  const [d, set] = useState(initial),
    [entries, store] = useState<Entry[]>([]),
    [active, select] = useState<Entry | null>(null),
    [returnTab, backTo] = useState(0),
    [tab, go] = useState(0),
    [pro, mode] = useState(false),
    [status, say] = useState(""),
    [busy, wait] = useState(false),
    [guide, help] = useState(false),
    [query, search] = useState(""),
    [ready, connected] = useState<boolean | null>(null);
  const [past, history] = useState<Model[]>([]),
    [future, redo] = useState<Model[]>([]);
  function resetStack() {
    history([]);
    redo([]);
  }
  function restore(back: boolean) {
    const old = back ? past : future;
    if (!old.length) return;
    if (back) {
      redo([d, ...future]);
      history(past.slice(1));
    } else {
      history([d, ...past]);
      redo(future.slice(1));
    }
    set(old[0]);
    say("");
  }
  const patch = (change: Partial<Model>) => {
    const changed = Object.keys(change).some(
      (k) =>
        ![
          "stage",
          "star",
          "memo",
          "answers",
          "label",
          "aiNote",
          "aiStale",
        ].includes(k),
    );
    showRestore("");
    history([d, ...past.slice(0, 29)]);
    redo([]);
    set({ ...d, ...change, ...(changed && d.aiNote ? { aiStale: true } : {}) });
    say("");
  };
  const [teams, orgs] = useState<Team[]>([]),
    [team, space] = useState(""),
    [manage, admin] = useState(false);
  const endpoint =
    "/api/models" + (team ? "?team=" + encodeURIComponent(team) : "");
  const current = teams.find((t) => t.id === team),
    viewer = !!team && (!current || current.role === "viewer");
  async function refresh() {
    const r = await localFetch("/api/teams", { cache: "no-store" });
    if (!r.ok) throw Error();
    orgs((await r.json()) as Team[]);
  }
  useEffect(() => {
    refresh().catch(() => {});
  }, []);
  const [loadError, loadFailed] = useState(false);
  const resume = useResume(
    {
      data: d,
      tab,
      pro,
      id: active?.id ?? null,
      version: active?.version ?? null,
    },
    !team && ready === true && !loadError,
  );

  const [restored, showRestore] = useState("");
  useEffect(() => {
    let stale = false;
    async function load() {
      const [r, items] = await Promise.all([
        localFetch(endpoint, { cache: "no-store" }),
        team ? Promise.resolve([]) : recent().catch(() => null),
      ]);
      if (!r.ok) throw Error();
      const list = (await r.json()) as Entry[];
      if (stale) return;
      store(list);
      if (!team) {
        loadFailed(!items);
        if (items) {
          const last = items[0],
            latest = list[0];
          const newer = latest && (!last || latest.updated > last.updated);
          const state = newer
            ? {
                id: latest.id,
                version: latest.version,
                tab: 0,
                pro: false,
                data: { ...initial(), ...latest.data },
              }
            : (last?.state ?? {
                id: null,
                version: null,
                tab: 0,
                pro: false,
                data: initial(),
              });
          const match = list.find(
            (e) => e.id === state.id && e.version === state.version,
          );
          select(match ?? null);
          set({ ...initial(), ...state.data });
          go(state.tab);
          mode(state.pro);
          resume.init(items, state);
          if (last || latest)
            showRestore(
              (state.data.name || "작성 중인 분석") +
                " · " +
                new Date(newer ? latest.updated : last.updated).toLocaleString(
                  "ko-KR",
                ) +
                " 작업 복원" +
                (state.id && !match
                  ? " · 기존 모델과 버전이 달라 사본으로 열었습니다."
                  : ""),
            );
        }
      }
      connected(true);
    }
    load().catch(() => {
      if (!stale) connected(false);
    });
    return () => {
      stale = true;
    };
  }, [endpoint]);
  function recover(r: Revision) {
    if (
      !team &&
      (!unsynced ||
        confirm("아직 자동 저장되지 않은 변경을 버리고 복원할까요?"))
    ) {
      select(null);
      set(structuredClone(r.state.data));
      resetStack();
      mode(r.state.pro);
      go(r.state.tab === 7 ? 0 : r.state.tab);
      showRestore(
        "이전 작업을 사본으로 열었습니다. 모델 저장 시 새 항목으로 등록됩니다.",
      );
    }
  }
  function switchTo(id: string) {
    if (
      team === id ||
      busy ||
      (unsynced && !confirm("저장하지 않은 변경을 버리고 이동할까요?"))
    )
      return;
    showRestore("");
    space(id);
    store([]);
    select(null);
    resetStack();
    set(initial());
    go(0);
    connected(null);
    say("");
    search("");
  }
  const dirty =
    JSON.stringify(d) !==
    JSON.stringify(active ? { ...initial(), ...active.data } : initial());
  const unsynced =
    team || !ready || loadError || !resume.on
      ? dirty
      : dirty && (resume.pending || resume.sending);
  useEffect(() => {
    if (!unsynced) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsynced]);
  const ok = valid(d),
    f = forecast(d),
    has =
      d.name.trim() &&
      +d.history[0][2] >= 0 &&
      d.history.every((row) => row[2] !== "" && isFinite(+row[2]));
  const problem = !has
    ? "기업명과 기준연도 매출액, 영업이익을 입력하세요."
    : +d.rate <= +d.g
      ? "할인율이 영구성장률보다 커야 합니다."
      : "숫자와 입력 범위를 확인하세요. 투자금과 보유 기간은 양수여야 합니다.";
  const years = f.years.map((_, i) => d.year + i + 1 + "E");
  function open(e: Entry | null, sample = false, destination = 0) {
    if (unsynced && !confirm("저장하지 않은 입력을 버리고 전환할까요?")) return;
    const a = initial();
    if (sample)
      Object.assign(a, {
        name: "예시 주식회사",
        evidence: practice(),
        source: "가상 사례 · 연습용 자료",
        fixed: "16",
        quality: {
          da: "3",
          multiple: "7",
          basis: "가상 사례 · 실습용 가정",
          items: [
            {
              title: "일회성 이전비",
              amount: "2",
              gain: false,
              verified: true,
              proof: "가상 증빙 · 본사 이전 완료",
            },
            {
              title: "한시적 영업 지원금",
              amount: "1",
              gain: true,
              verified: true,
              proof: "가상 증빙 · 당기 지원 종료",
            },
            {
              title: "반복 여부 미확인 자문료",
              amount: "0.8",
              gain: false,
              verified: false,
              proof: "재계약 확인 필요",
            },
          ],
        },
        industry: industries[1],
        history: [
          ["78", "90", "105"],
          ["5", "8", "12"],
        ],
        cash: "15",
        debt: "8",
        ask: "120",
        deal: ["60", "5.5", "7", "20", "30"],
        cost: "100",
        exit: "180",
        label: "예시 기본안",
      });
    showRestore("");
    select(e);
    resetStack();
    set(e ? { ...initial(), ...structuredClone(e.data) } : a);
    backTo(0);
    go(destination);
    say("");
    search("");
  }
  async function save(copy = false) {
    if (viewer || !ok) {
      say(viewer ? "조회 전용입니다." : problem);
      return;
    }
    let data = d;
    if (copy) {
      const label = prompt("새 시나리오 이름", d.label + " 복사본")?.trim();
      if (!label) return;
      if (label.length > 80) return say("이름은 80자 이하로 입력하세요.");
      data = { ...d, label };
    }
    wait(true);
    try {
      const res = await localFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Larix": "1" },
        body: JSON.stringify({
          data,
          id: copy ? null : active?.id,
          version: active?.version,
        }),
      });
      if (res.status === 409)
        return say(
          "다른 창에서 수정되었습니다. 사본으로 저장해 변경 내용을 보존하세요.",
        );
      if (res.status === 413)
        return say("모델 크기가 저장 한도를 초과했습니다.");
      if (!res.ok) throw Error();
      const e = { ...((await res.json()) as Entry), data };
      store([e, ...entries.filter((x) => x.id !== e.id)]);
      select(e);
      resetStack();
      set(data);
      say("저장 완료");
      connected(true);
    } catch {
      say("입력값은 그대로 있습니다. 연결을 확인한 뒤 다시 저장해 주세요.");
    } finally {
      wait(false);
    }
  }
  function updateRow(
    key: "history" | "params",
    i: number,
    j: number,
    x: string,
  ) {
    const arr = d[key].map((r) => r.slice());
    if (j < 0) arr[i].fill(x);
    else arr[i][j] = x;
    patch({ [key]: arr });
  }
  function paste(text: string, i: number, j: number) {
    const rows = text
      .replace(/(?:\r?\n)+$/, "")
      .split(/\r?\n/)
      .map((r) => r.split("\t"));
    const h = d.history.map((r) => r.slice());
    if (rows.length + i > 2 || rows.some((r) => r.length + j > 3))
      return say("최대 2행 × 3열입니다. 좌측 첫 셀에서 붙여넣어 주세요.");
    for (const [a, row] of rows.entries())
      for (const [b, x] of row.entries()) {
        if (!x.trim()) continue;
        const v = amount(x, 1);
        if (!v)
          return say(
            "표 제목이 있으면 재무자료 불러오기에서 표 붙여넣기를 선택하세요. 금액 표기도 확인하세요.",
          );
        h[i + a][j + b] = v;
      }
    patch({ history: h });
  }
  function download() {
    const bs = statements(d);
    const rows = [
      ["기준연도", d.year],
      ["현금", d.cash],
      ["이자부채", d.debt],
      ["과거 실적", d.year - 2, d.year - 1, d.year],
      ["매출액", ...d.history[0]],
      ["영업이익", ...d.history[1]],
      ["단위 억원 / %", ...years],
      ...fields.flatMap((k, i) =>
        d.plan && i < 2 ? [] : [[k, ...d.params[i]]],
      ),
      ...labels.map((k, i) => [k, ...f.years.map((y) => Object.values(y)[i])]),
      ...Object.keys(bs[0]).map((k, i) => [
        [
          "영업비용",
          "이자비용",
          "법인세",
          "순이익",
          "영업현금흐름",
          "투자현금흐름",
          "현금증감",
          "기말현금",
          "유형자산",
          "순운전자본",
          "순액자산",
          "부채",
          "자본",
          "대차 차이",
        ][i],
        ...bs.map((y) => y[k as keyof typeof y]),
      ]),
      ["할인율", d.rate],
      ["영구성장률", d.g],
      ["잔존가치 현가", f.tv],
      ["영업가치", f.ev],
      ["지분가치", f.equity],
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + rows.map((r) => r.join(",")).join("\r\n")], {
        type: "text/csv",
      }),
    );
    a.download = d.name + "-" + d.label + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function num(
    key:
      | "ask"
      | "swing"
      | "debt"
      | "cash"
      | "rate"
      | "g"
      | "holding"
      | "cost"
      | "exit",
    label: string,
    unit = "억원",
  ) {
    return (
      <label>
        {label}
        <span className="input">
          <input
            type="number"
            step="any"
            placeholder="직접 입력"
            value={d[key]}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
          {unit}
        </span>
      </label>
    );
  }
  const summary = (
    <section className="summary">
      <div className="row">
        <ChartNoAxesCombined size={20} />
        5개년 추정 요약
      </div>
      {ok ? (
        <>
          <small>DCF 지분가치 · 추정 가정 기준</small>
          <h1>{fmt(f.equity)} 억원</h1>
          <div className="bars">
            {f.years.map((y, i) => (
              <div key={i}>
                <small>{fmt(y.rev)}</small>
                <i
                  style={{
                    height: Math.max(
                      1,
                      (90 * y.rev) / Math.max(...f.years.map((a) => a.rev), 1),
                    ),
                  }}
                />
                <small>{d.year + i + 1}</small>
              </div>
            ))}
          </div>
          <small>추정 매출액 · 억원</small>
          {tab === 0 && (
            <p>
              재무 추정에서 매출과 이익률을 확인하세요. 차입금은 직접 입력해야
              합니다.
            </p>
          )}
          <hr />
          <div className="line">
            5년 차 영업이익 <b>{fmt(f.years[4].op)}억</b>
          </div>
          <div className="line">
            할인율 / 성장률{" "}
            <b>
              {d.rate}% / {d.g}%
            </b>
          </div>
        </>
      ) : (
        <>
          <Art />
          <h3>실적에서 기업가치까지</h3>
          <p>
            기준연도 실적을 입력하면 향후 5년의 매출과 현금흐름을 추정합니다.
          </p>
        </>
      )}
    </section>
  );
  const table = (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {["항목 · 억원", ...years].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((l, i) => (
            <tr key={l}>
              <td>{l}</td>
              {f.years.map((y, j) => (
                <td key={j}>{fmt(Object.values(y)[i])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const metrics = (arr: (string | number)[][]) => (
    <div className="metrics">
      {arr.map(([k, v]) => (
        <div key={k}>
          {k}
          <b>{typeof v === "number" ? fmt(v) + "억" : v}</b>
        </div>
      ))}
    </div>
  );
  const list = entries.filter((e) =>
    (e.data.name + " " + e.data.label)
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  if (ready === null)
    return (
      <main>
        <section role="status">
          저장한 모델과 마지막 작업을 불러오는 중입니다…
        </section>
      </main>
    );
  return (
    <>
      <header>
        <div className="wrap">
          <div className="brand">
            <Layers size={30} strokeWidth={2.6} /> Larix <span>Finance</span>
          </div>
          <button
            className={tab === 7 ? "active" : ""}
            onClick={() => {
              backTo(0);
              go(7);
            }}
          >
            <FolderOpen />내 모델 <em>{entries.length}</em>
          </button>
          <button className="help right" onClick={() => help(true)}>
            <BookOpen />
            사용 가이드
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => open(null)}
          >
            <Plus />새 분석
          </button>
        </div>
      </header>
      {manage && (
        <Teams
          teams={teams}
          current={team}
          switchTo={switchTo}
          refresh={refresh}
          close={() => admin(false)}
        />
      )}
      <main>
        <StorageBar/>
        <ScreenExport title={tab < 7 ? [d.name,tabs[tab]].filter(Boolean).join(" · ") :
          ["내 모델","기업 발굴 · 업종 비교","관심기업","IPO 공모가 · 매도"][tab-7]} />
        <fieldset disabled={busy}>
          {!team && (
            <div className="resumeBar" role="status">
              {!ready || loadError ? (
                <>
                  <strong>
                    자동 저장을 위해 서버 연결을 확인해 주세요.
                  </strong>
                  
                </>
              ) : resume.error ? (
                <>
                  <strong>{resume.error}</strong>
                  <button onClick={resume.retry}>다시 시도</button>
                </>
              ) : (
                <>
                  <strong>
                    {resume.pending || resume.sending
                      ? "자동 저장 중…"
                      : resume.rows.length
                        ? "작업 기록 · " +
                          new Date(resume.rows[0].updated).toLocaleTimeString(
                            "ko-KR",
                          )
                        : "자동 저장 켜짐"}
                  </strong>
                  {restored && (
                    <span>
                      {restored}{" "}
                      <button
                        onClick={() => showRestore("")}
                        aria-label="복원 안내 닫기"
                      >
                        ×
                      </button>
                    </span>
                  )}
                  <button onClick={() => go(7)}>작업 이력</button>
                </>
              )}
            </div>
          )}
          <div className="marketnav">
            <button className={tab < 8 ? "on" : ""} onClick={() => go(0)}>
              기업 분석
            </button>
            <button className={tab === 8 ? "on" : ""} onClick={() => go(8)}>
              기업 발굴 · 업종 비교
            </button>
            <button className={tab === 9 ? "on" : ""} onClick={() => go(9)}>
              관심기업
            </button>
          <button className={tab===10?"on":""} onClick={()=>go(10)}>IPO 공모가 · 매도</button>
          </div>
          {tab < 7 && (past.length > 0 || future.length > 0 || has) && (
            <div className="edittools">
              <strong>
                {dirty ? "모델 저장 전" : active ? "모델 저장됨" : "새 분석"}
              </strong>
              <button disabled={!past.length} onClick={() => restore(true)}>
                되돌리기
              </button>
              <button disabled={!future.length} onClick={() => restore(false)}>
                다시 실행
              </button>
              <button
                disabled={viewer || !ok}
                className="primary"
                onClick={() => save()}
              >
                모델 저장
              </button>
            </div>
          )}
          {tab === 0 && !has && (
            <div className="welcome">
              <div>
                <small>LARIX FINANCE　 /　 투자심사</small>
                <h1>이 회사를 얼마에 인수할 수 있을까요?</h1>
                <p>
                  기업을 검색하거나 사업보고서를 올리면 실적과 추정치를
                  연결합니다.
                </p>
              </div>
              <button onClick={() => open(null, true, 0)}>
                120억 인수 사례 체험
              </button>
            </div>
          )}
          {(tab === 7 || tab === 0) && (
            <div className="launch">
              {[
                {
                  i: 5,
                  icon: ScanSearch,
                  label: "재무제표 포렌식",
                  info: "문서 대조 · 이익의 질 · 주석",
                },
                {
                  i: 6,
                  icon: NotebookPen,
                  label: "AI 투자심사보고서",
                  info: "심사위원회 · PDF · PPT",
                },
                {
                  i: 3,
                  icon: Scale,
                  label: "기업가치 평가",
                  info: "DCF 분포 · 제시가 역산",
                },
                {
                  i: 4,
                  icon: Landmark,
                  label: "인수 시뮬레이션",
                  info: "협상 테이블 · 조건별 비교",
                },
              ].map(({ i, icon: Icon, label, info }) => (
                <button
                  key={i}
                  onClick={() => {
                    go(i);
                    say("");
                  }}
                >
                  <Icon />
                  <strong>{label}</strong>
                  <small>{info}</small>
                </button>
              ))}
            </div>
          )}
          {tab===10?<Ipo/>:tab >= 8 ? (
            <Market
              key={tab}
              watch={tab === 9}
              d={d}
              onModel={(m) => {
                if (
                  unsynced &&
                  !confirm(
                    "저장하지 않은 변경사항을 버리고 선택 기업으로 전환할까요?",
                  )
                )
                  return;
                select(null);
                resetStack();
                set(m);
                say("");
                go(0);
              }}
            />
          ) : tab === 7 ? (
            <>
              <div className="line intro">
                <h1>내 모델</h1>
                <button onClick={() => go(0)}>편집 화면으로</button>
              </div>
              {!team && (
                <section>
                  <h2>최근 작업 이력</h2>
                  <p>
                    최근 자동 저장 30건을 보관합니다. 이전 작업은 사본으로
                    열립니다. 계속 보관할 분석은 모델 저장을 눌러 주세요.
                  </p>
                  <details open={resume.rows.length <= 4}>
                    <summary>자동 저장 기록 {resume.rows.length}건</summary>
                    <div className="resumeList">
                      {resume.rows.map((r) => (
                        <div className="resumeBar" key={r.seq}>
                          <strong>
                            {r.state.data.name || "기업명 미입력"} ·{" "}
                            {r.state.data.label}
                          </strong>
                          <span>
                            {
                              [...tabs, "내 모델", "기업 발굴", "관심기업","IPO"][
                                r.state.tab
                              ]
                            }{" "}
                            · {new Date(r.updated).toLocaleString("ko-KR")}
                          </span>
                          <button onClick={() => recover(r)}>사본 열기</button>
                        </div>
                      ))}
                    </div>
                  </details>
                </section>
              )}
              <div className="stats book">
                {[
                  ["저장 모델", entries.length],
                  ["관심 모델", entries.filter((e) => e.data.star).length],
                  [
                    "실사 중",
                    entries.filter((e) => e.data.stage === "실사 중").length,
                  ],
                  [
                    "심의 대기",
                    entries.filter((e) => e.data.stage === "심의 대기").length,
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              <section>
                <div className="row">
                  <Search />
                  <input
                    placeholder="기업명 또는 시나리오 검색"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
                {list.length === 0 ? (
                  <div className="empty">
                    {entries.length
                      ? "검색 결과가 없습니다."
                      : "아직 저장한 모델이 없습니다."}
                    <button className="primary" onClick={() => open(null)}>
                      새 분석 시작
                    </button>
                  </div>
                ) : (
                  <Desk
                    key={team}
                    items={list}
                    open={(e) => open(e, false, returnTab)}
                  />
                )}
              </section>
            </>
          ) : (
            <>
              <div className="line intro">
                <div>
                  <h1>{d.name || "새 기업 분석"}</h1>
                  <p>
                    {pro
                      ? "연도별 가정을 직접 조정하고 계산 내역을 검토하세요."
                      : has
                        ? d.year + "년 기준 · " + d.label + " · 단위 억원"
                        : "DART에서 기업을 검색하거나 사업보고서 PDF를 올리세요."}
                  </p>
                </div>
                <div className="switch">
                  {["일반 모드", "전문가 모드"].map((x, i) => (
                    <button
                      className={pro === !!i ? "current" : ""}
                      key={x}
                      onClick={() => mode(!!i)}
                    >
                      {x}
                    </button>
                  ))}
                </div>
              </div>
              <nav>
                {tabs.map((l, i) => {
                  const Icon = icons[i];
                  return (
                    <button
                      className={tab === i ? "chosen" : ""}
                      key={i}
                      onClick={() => {
                        go(i);
                        say("");
                      }}
                    >
                      <Icon />
                      {l}
                    </button>
                  );
                })}
              </nav>
              <div className="grid">
                <div className="left">
                  {tab !== 0 && !has && (
                    <section className="entry">
                      <h2>{tabs[tab]} 시작</h2>
                      <p>
                        재무자료를 불러오거나 가상 기업으로 먼저 체험하세요.
                        주석 분석에는 연간 사업보고서 PDF가 필요합니다.
                      </p>
                      <div className="dealbar">
                        <button
                          className="primary"
                          onClick={() => open(null, true, tab)}
                        >
                          예시로 바로 보기
                        </button>
                        <button
                          onClick={() => {
                            backTo(tab);
                            go(7);
                          }}
                        >
                          저장 모델 찾기
                        </button>
                        <button onClick={() => go(0)}>직접 입력</button>
                      </div>
                      <ImportPanel d={d} patch={patch} />
                    </section>
                  )}
                  {tab === 0 && ok && <Ask d={d} go={go} />}
                  {tab === 0 && (
                    <>
                      {has && !ok && (
                        <div className="error">
                          {problem}{" "}
                          <button onClick={() => go(3)}>평가 입력 확인</button>
                          <button onClick={() => go(5)}>이익 조정 확인</button>
                        </div>
                      )}
                      {ok && (
                        <section>
                          <Decision d={d} patch={patch} />
                          <div className="dealbar">
                            <button className="primary" onClick={() => go(5)}>
                              이익 조정 및 포렌식
                            </button>
                            <button onClick={() => go(6)}>
                              심사보고서 보기
                            </button>
                          </div>
                        </section>
                      )}
                      <section className="entry">
                        <ImportPanel
                          key={(active?.id || "new") + d.year + d.source}
                          d={d}
                          patch={patch}
                        />
                      </section>
                      {(has || d.evidence) && (
                        <section>
                          <div className="dealbar">
                            <strong>
                              실사 우선 점검{" "}
                              {inspect(d).filter((x) => x.flag).length}건 · 자료
                              부족{" "}
                              {inspect(d).filter((x) => x.flag === null).length}
                              건
                            </strong>
                            <button onClick={() => go(5)}>
                              재무 포렌식 열기
                            </button>
                            <button className="primary" onClick={() => go(4)}>
                              인수 조건 분석
                            </button>
                          </div>
                          <Snapshot d={d} />
                        </section>
                      )}
                      <section>
                        <div className="line">
                          <h2>
                            <Building2 />
                            기업 기본정보
                          </h2>
                          <button
                            className="link"
                            onClick={() => open(null, true)}
                          >
                            예시 데이터 채우기
                          </button>
                        </div>

                        <div className="fields">
                          <label>
                            기업명
                            <input
                              maxLength={80}
                              placeholder="기업명을 입력하세요"
                              value={d.name}
                              onChange={(e) => patch({ name: e.target.value })}
                            />
                          </label>
                          <label>
                            업종
                            <select
                              value={d.industry}
                              onChange={(e) =>
                                patch({ industry: e.target.value })
                              }
                            >
                              {industries.map((s) => (
                                <option key={s}>{s}</option>
                              ))}
                            </select>
                          </label>
                          <label>
                            기준연도
                            <select
                              value={d.year}
                              onChange={(e) => patch({ year: +e.target.value })}
                            >
                              {Array.from({ length: 40 }, (_, i) => (
                                <option key={i} value={2030 - i}>
                                  {2030 - i}년
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            시나리오 이름
                            <input
                              maxLength={80}
                              value={d.label}
                              onChange={(e) => patch({ label: e.target.value })}
                            />
                          </label>
                        </div>
                      </section>
                      <section>
                        <div className="line">
                          <h2>
                            <Table2 />
                            과거 재무 실적
                          </h2>
                          <small>단위 · 억원</small>
                        </div>
                        <p>기준연도만 입력해도 분석할 수 있습니다.</p>
                        <div className="scroll">
                          <table>
                            <thead>
                              <tr>
                                <th>계정과목</th>
                                {[-2, -1, 0].map((t) => (
                                  <th key={t}>
                                    {d.year + t}년{!t && <strong> *</strong>}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {["매출액", "영업이익"].map((x, i) => (
                                <tr key={x}>
                                  <td>{x}</td>
                                  {d.history[i].map((v, j) => (
                                    <td key={j}>
                                      <input
                                        aria-label={x + (d.year + j - 2)}
                                        placeholder="–"
                                        type="number"
                                        step="any"
                                        value={v}
                                        onChange={(e) =>
                                          updateRow(
                                            "history",
                                            i,
                                            j,
                                            e.target.value,
                                          )
                                        }
                                        onPaste={(e) => {
                                          e.preventDefault();
                                          paste(
                                            e.clipboardData.getData("text"),
                                            i,
                                            j,
                                          );
                                        }}
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <small className="row tip">
                          <FileSpreadsheet />
                          엑셀에서 숫자 영역을 복사해 첫 셀에 붙여넣을 수
                          있습니다.
                        </small>
                        <div className="fields">
                          {num("cash", "현금 및 현금성 자산")}
                          {num("debt", "이자발생부채")}
                        </div>
                      </section>
                    </>
                  )}
                  {tab === 0 && <Review d={d} patch={patch} />}
                  {tab === 1 && (
                    <>
                      <Drivers d={d} patch={patch} />
                      <section>
                        <div className="line">
                          <h2>
                            <SlidersHorizontal />
                            추정 가정
                          </h2>
                          <button
                            className="link"
                            disabled={!!d.plan || !has || +d.history[0][2] <= 0}
                            onClick={() => {
                              let a = d.params.map((r) => r.slice()),
                                [r, o] = d.history;
                              a[1].fill(((+o[2] / +r[2]) * 100).toFixed(3));
                              if (+r[1] > 0)
                                a[0].fill(
                                  ((+r[2] / +r[1] - 1) * 100).toFixed(3),
                                );
                              patch({ params: a });
                            }}
                          >
                            최근 실적률 적용
                          </button>
                        </div>
                        <p>
                          초기값은 예시입니다. 최근 실적률 적용 시 기준연도
                          영업이익률과 계산 가능한 전년 대비 매출 성장률을 5년간
                          적용합니다.
                        </p>
                        {pro ? (
                          <div className="scroll">
                            <table>
                              <thead>
                                <tr>
                                  <th>단위 %</th>
                                  {years.map((y) => (
                                    <th key={y}>{y}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {fields.map((l, i) =>
                                  d.plan && i < 2 ? null : (
                                    <tr key={i}>
                                      <td title={hints[i]}>{l}</td>
                                      {d.params[i].map((v, j) => (
                                        <td key={j}>
                                          <input
                                            aria-label={l + years[j]}
                                            type="number"
                                            step="any"
                                            value={v}
                                            onChange={(e) =>
                                              updateRow(
                                                "params",
                                                i,
                                                j,
                                                e.target.value,
                                              )
                                            }
                                          />
                                        </td>
                                      ))}
                                    </tr>
                                  ),
                                )}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="fields">
                            {fields.map((l, i) =>
                              d.plan && i < 2 ? null : (
                                <label key={i}>
                                  {l}
                                  <span className="input">
                                    <input
                                      type="number"
                                      step="any"
                                      placeholder="연도별 상이"
                                      value={
                                        new Set(d.params[i]).size === 1
                                          ? d.params[i][0]
                                          : ""
                                      }
                                      onChange={(e) =>
                                        updateRow(
                                          "params",
                                          i,
                                          -1,
                                          e.target.value,
                                        )
                                      }
                                    />
                                    %
                                  </span>
                                  <small>{hints[i]}</small>
                                </label>
                              ),
                            )}
                          </div>
                        )}
                        {!pro && (
                          <p>
                            값을 입력하면 해당 항목의 5개년 가정이 모두
                            바뀝니다.
                          </p>
                        )}
                      </section>
                      {ok && (
                        <section>
                          <h2>추정 손익과 현금흐름</h2>
                          {table}
                        </section>
                      )}
                    </>
                  )}
                  {tab === 3 && ok && (
                    <section>
                      <Decision d={d} />
                    </section>
                  )}
                  {tab === 3 && (
                    <>
                      <section>
                        <h2>현금흐름할인법 · DCF</h2>
                        <div className="fields">
                          {num("rate", "가중평균자본비용", "%")}
                          {num("g", "영구성장률", "%")}
                        </div>
                        {ok && (
                          <>
                            {metrics([
                              ["영업가치", f.ev],
                              ["순현금", +d.cash - +d.debt],
                              ["지분가치", f.equity],
                            ])}
                            <p>
                              5개년 현금흐름 현재가치 {fmt(f.pv)}억과 잔존가치
                              현재가치 {fmt(f.tv)}억을 합산한 뒤 순현금을
                              더했습니다.
                            </p>
                            {f.tv <= 0 && (
                              <p className="error">
                                마지막 연도 현금흐름이 0 이하입니다. 잔존가치
                                가정을 재검토하세요.
                              </p>
                            )}
                          </>
                        )}
                      </section>
                      <section>
                        {ok ? (
                          <Scenarios d={d} patch={patch} />
                        ) : (
                          <div className="fields">
                            {num("ask", "제시가", "억원")}
                            {num("swing", "변동폭", "%p")}
                          </div>
                        )}
                      </section>
                      {ok && (
                        <section>
                          <h2>지분가치 민감도 · 억원</h2>
                          <div className="scroll">
                            <table>
                              <thead>
                                <tr>
                                  <th>할인율 / 성장률</th>
                                  {[-1, -0.5, 0, 0.5, 1].map((x) => (
                                    <th key={x}>{fmt(+d.g + x)}%</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {[-1, -0.5, 0, 0.5, 1].map((x) => (
                                  <tr key={x}>
                                    <td>{fmt(+d.rate + x)}%</td>
                                    {[-1, -0.5, 0, 0.5, 1].map((y) => {
                                      const a = {
                                        ...d,
                                        rate: String(+d.rate + x),
                                        g: String(+d.g + y),
                                      };
                                      return (
                                        <td
                                          key={y}
                                          className={!x && !y ? "focus" : ""}
                                        >
                                          {valid(a)
                                            ? fmt(forecast(a).equity)
                                            : "–"}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      )}
                    </>
                  )}
                  {tab === 5 && has && (
                    <>
                      <section>
                        <Compare d={d} patch={patch} />
                      </section>
                      <section>
                        <Earnings d={d} patch={patch} />
                      </section>
                      <section>
                        <Diligence d={d} patch={patch} />
                      </section>
                      <section>
                        <Peers d={d} models={entries.map((x) => x.data)} />
                      </section>
                    </>
                  )}
                  {tab === 4 && ok && (
                    <Studio
                      key={JSON.stringify([d.ask, d.deal, d.name])}
                      d={d}
                      patch={patch}
                    />
                  )}
                  {tab === 4 && has && (
                    <section>
                      <Acquisition d={d} patch={patch} />
                    </section>
                  )}
                  {tab === 4 && has && (
                    <section>
                      <h2>
                        <BriefcaseBusiness />
                        별도 지분투자 계산
                      </h2>
                      <p>
                        보유 지분의 매입금액과 예상 회수금액을 입력하세요. 중간
                        배당, 희석, 세금 및 거래비용은 제외합니다.
                      </p>
                      <div className="fields">
                        {num("cost", "지분 매입금액")}
                        {num("exit", "예상 회수금액")}
                        {num("holding", "보유 기간", "년")}
                      </div>
                      {ok &&
                        d.cost &&
                        d.exit &&
                        metrics([
                          ["회수 차익", +d.exit - +d.cost],
                          ["투자배수", fmt(+d.exit / +d.cost) + "배"],
                          [
                            "연환산 수익률",
                            fmt(
                              ((+d.exit / +d.cost) ** (1 / +d.holding) - 1) *
                                100,
                            ) + "%",
                          ],
                        ])}
                    </section>
                  )}
                  {tab === 2 && <Statements d={d} patch={patch} ok={ok} />}
                  {tab === 6 && ok && (
                    <>
                      <Report
                        d={d}
                        patch={patch}
                        models={entries.map((x) => x.data)}
                      />
                      <Review d={d} patch={patch} />
                    </>
                  )}
                  {!ok && ((tab > 0 && has) || status) && (
                    <div className="error">{problem}</div>
                  )}
                  <div className="actions">
                    {tab > 0 && (
                      <button onClick={() => go(tab - 1)}>이전</button>
                    )}
                    <button
                      disabled={viewer}
                      className="right"
                      onClick={() => save()}
                    >
                      <Save />
                      모델 저장
                    </button>
                    {tab < 6 && (
                      <button
                        className="primary"
                        onClick={() => {
                          if (!ok && tab === 0) return say(problem);
                          go(tab + 1);
                          say("");
                          window.scrollTo(0, 0);
                        }}
                      >
                        {tabs[tab + 1]} 보기
                      </button>
                    )}
                  </div>
                </div>
                <aside>
                  {summary}
                  <section>
                    <h3>분석 단계</h3>
                    {tabs.map((x, i) => (
                      <button
                        key={x}
                        className={"step " + (tab === i ? "selected" : "")}
                        onClick={() => go(i)}
                      >
                        <em>{i < tab && ok ? <Check /> : i + 1}</em>
                        {x}
                      </button>
                    ))}
                  </section>
                  {ok && (
                    <section className="tools">
                      <button disabled={viewer} onClick={() => save(true)}>
                        <Copy />
                        시나리오 사본 저장
                      </button>
                      <Excel d={d} />
                      <button onClick={download}>
                        <Download />
                        추정표 CSV 다운로드
                      </button>
                    </section>
                  )}
                  <small className="row">
                    <CloudCheck />
                    {ready
                      ? viewer
                        ? "조회 전용"
                        : dirty
                          ? "모델 저장 전"
                          : active
                            ? "모델 저장됨"
                            : "모델 저장 가능"
                      : ready === null
                        ? "저장소 연결 확인 중"
                        : "서버 저장 실패"}
                  </small>
                </aside>
              </div>
            </>
          )}
        </fieldset>
      </main>
      {status && (
        <button className="toast" onClick={() => say("")}>
          {status}
          <X />
        </button>
      )}
      {guide && (
        <div className="overlay">
          <section role="dialog" aria-label="사용 가이드">
            <div className="line">
              <h2>사용 가이드</h2>
              <button onClick={() => help(false)}>
                <X />
                닫기
              </button>
            </div>
            <h3>기업 등록</h3>
            <p>
              금액은 억원 단위입니다. 5천만원은 0.5로 입력하세요. 과거 실적은
              매출액, 영업이익 순으로 오래된 연도부터 붙여넣으세요.
            </p>
            <h3>일반 · 전문가 모드</h3>
            <p>
              두 모드는 같은 데이터를 사용합니다. 일반 모드에서 비율을 변경하면
              해당 행 전체에 적용됩니다. 전문가 모드에서는 연도별로 편집합니다.
              초기 가정은 예시입니다. 사업 모델을 적용하면 수식으로 매출과
              영업비용을 산출합니다. 단가도 억원 기준입니다.
            </p>
            <h3>계산 방식</h3>
            <p>
              연간 현금흐름 = 영업이익 − 영업 세금 + 감가상각비 − 설비투자 −
              순운전자본 증가액. 기초 운전자본 미입력 시 추정 첫해 비율을
              사용합니다. 결손금 이월은 적용하지 않습니다.
            </p>
            <p>
              연말 할인 기준입니다. 잔존가치는 5년 차 현금흐름 × (1 +
              영구성장률) ÷ (할인율 − 영구성장률)로 계산한 뒤 5년 할인합니다.
              금융업 등 일반 기업의 현금흐름 모델이 맞지 않는 경우 별도 검토가
              필요합니다.
            </p>
            <h3>모델 관리</h3>
            <p>
              분석 입력값과 마지막 탭은 서버에 자동 저장됩니다. 공개 주소에서는 같은 브라우저의 쿠키로 기록을 찾습니다. 쿠키를 지우기 전에 기록을 내보내세요.
              업로드 원본과 적용 전 미리보기는 저장되지 않습니다. 모델 저장은
              현재 버전을 갱신합니다. 기존 가정을 보존하려면 시나리오 사본
              저장을 사용하세요.
            </p>
          </section>
        </div>
      )}
    </>
  );
}
