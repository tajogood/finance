"use client";
import { indicators, number as n, percent, hurdle } from "./analysis";
import { checks } from "./reconcile";
import { simulate, inspect } from "./deal";
import { forecast, type Model } from "./model";
export default function Panel({ d }: { d: Model }) {
  const v = indicators(d),
    s = simulate(d),
    down = simulate(d, true),
    f = forecast(d),
    risks = inspect(d).filter((x) => x.flag),
    diff = checks(d),
    need = hurdle(d);
  const rows = [
    [
      "사업성 검토",
      "전년 대비 매출 " +
        percent(v.growth) +
        " · 영업이익률 " +
        percent(v.margin) +
        ". " +
        (need != null
          ? "제시가에 필요한 연 성장률 " +
            percent(need) +
            "를 뒷받침할 수주와 재계약률을 확인하세요."
          : "추정 매출을 뒷받침하는 계약과 고객별 반복 매출을 확인하세요."),
    ],
    [
      "재무 실사",
      risks.length +
        "개 지표 점검 · 비교 문서 " +
        diff.length +
        "개 중 수치 차이 " +
        diff.reduce((a, x) => a + x.differences.length, 0) +
        "건, 비교 제외 " +
        diff.filter((x) => x.reason).length +
        "개. " +
        (risks[0]?.question || "일회성 이익의 반복 가능성을 검증하세요."),
    ],
    [
      "반대 의견",
      down
        ? "매출 하락 시 추가 출자 " +
          n(down.extra) +
          "억 · " +
          (down.exit == null
            ? "매각가를 산출할 수 없습니다."
            : "회수액 " + n(down.exit) + "억입니다.")
        : "하방 위험을 산출하려면 양수의 초기 출자액과 제시가가 필요합니다.",
    ],
    [
      "의장 검토",
      diff.some((x) => x.differences.length || x.reason)
        ? "문서 기준과 금액 차이부터 해소하세요."
        : s?.limit != null && +d.ask > s.limit
          ? "목표 IRR 기준으로 가격 또는 금융 조건을 재검토하세요."
          : "DCF 지분가치 " +
            n(f.equity) +
            "억의 기초 가정과 미확인 실사 자료를 대조하세요.",
    ],
  ];
  return (
    <div className="brief">
      <h3>심사위원회 · 규칙 기반 사전 검토</h3>
      {rows.map(([k, v]) => (
        <div key={k}>
          <strong>{k}</strong>
          <span>{v}</span>
        </div>
      ))}
      <small>
        AI 의견은 별도 요청 시 한 모델이 네 관점을 나누어 작성합니다.
      </small>
    </div>
  );
}
