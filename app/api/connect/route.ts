import { checks } from "../../reconcile";
import { quality } from "../../quality";
import { topics } from "../../notes";
import { inspect, simulate } from "../../deal";
import { dart, errorText } from "./dart";
import { getChatGPTUser } from "../../chatgpt-auth";
import { forecast, valid } from "../../model";
export const dynamic = "force-dynamic";
const reply = (v: unknown, status = 200) =>
  Response.json(v, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(req: Request) {
  if (
    !(await getChatGPTUser()) ||
    req.headers.get("x-larix") !== "1" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({}, 403);
  try {
    const { key, kind, code, year, basis, data } = (await req.json()) as any;
    if (kind === "ai") {
      if (typeof key !== "string" || !key.trim() || key.length > 600)
        return reply({ error: "인증키를 확인하세요." }, 400);
      if (!valid(data)) return reply({}, 400);
      const {
        year,
        industry,
        params,
        rate,
        g,
        history,
        debt,
        cash,
        holding,
        cost,
        exit,
      } = data;
      const input = JSON.stringify({
        year,
        industry,
        history,
        params,
        rate,
        g,
        debt,
        cash,
        holding,
        cost,
        exit,
        crossChecks: checks(data),
        forecast: forecast(data),
        normalized: quality(data),
        multiple: data.quality?.multiple,
        screening: inspect(data).map(({ title, flag, detail }) => ({
          title,
          flag,
          detail,
        })),
        noteIndex: data.evidence?.notes?.map(
          (h: { topic: number; page: number }) => ({
            topic: topics[h.topic][0],
            page: h.page,
          }),
        ),
        ask: data.ask,
        deal: data.deal,
        base: simulate(data),
        stress: simulate(data, true),
      });
      const r = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        redirect: "manual",
        cache: "no-store",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4.1-mini",
          store: false,
          instructions:
            "normalized는 확인 처리된 이익 조정 결과로 op는 조정 영업이익, adjusted는 정상화 EBITDA, equity는 입력 배수 적용 지분가치다. null은 산출 제외다. 배수는 시장에서 검증되지 않은 입력 가정임을 명시한다. 투자심사위원회용 한국어 초안을 작성한다. 사업 담당, 재무실사 담당, 반대 심사역, 심의 의장의 네 단락을 작성한다. 각자 수치 근거와 반론을 제시하고 의장은 쟁점과 협상 조건, 선결 자료, 경영진 질문을 정리한다. crossChecks에 문서 번호와 수치 차이가 있으면 출처 확인을 요청한다. 자료 부족은 일치로 해석하지 않는다. noteIndex는 문구 위치일 뿐이다. 본문을 보지 못한 상태에서 위험이나 거래 금액을 단정하지 말고 실사 질문에만 해당 쪽수를 인용한다. 입력 수치만 근거로 과거 실적, 5년 추정, 현금흐름, 잔존가치 의존도, 검증할 가정과 실사 질문을 구분해 1500자 안에 작성. screening의 flag가 true이면 실사 우선 항목, null이면 자료 부족으로 구분하고 추정으로 채우지 않는다. ask는 지분 100% 제시가, deal은 인수대출,금리(%),매각배수,목표IRR(%),매출하락폭(%)이다. base와 stress가 있으면 제시가와 목표 상한(limit), 첫 부족 연도(first), 추가출자(extra), IRR을 비교하고 확인할 협상 조건을 제시한다. 실사 지표를 부정으로 단정하지 않는다. 매매 권유 금지. 금액 억원. history는 매출과 영업이익 순, params는 매출성장률,영업이익률,세율,감가상각비율,설비투자율,운전자본비율(%) 순이다. forecast가 최종 계산 결과이며 사용자 수식으로 일부 비율이 무시될 수 있다. 빈칸은 미입력이다.",
          input,
        }),
        signal: AbortSignal.timeout(45000),
      });
      const result = (await r.json()) as any;
      const text = result.output
        ?.flatMap((x: any) => x.content || [])
        .find((x: any) => x.type === "output_text")?.text;
      return text
        ? reply({ text })
        : reply(
            {
              error:
                "AI 응답 실패 · 키와 모델 접근 권한, 사용 한도를 확인하세요. " +
                r.status,
            },
            502,
          );
    }
    if (!["index", "accounts"].includes(kind)) return reply({}, 400);
    if (
      kind === "accounts" &&
      (!/^\d{8}$/.test(code) ||
        !/^\d{4}$/.test(year) ||
        !["CFS", "OFS"].includes(basis))
    )
      return reply({}, 400);
    try {
      return await dart(kind, code, year, basis);
    } catch (e) {
      return reply({ error: errorText(e) }, 502);
    }
  } catch {
    return reply(
      { error: "외부 서비스 연결 실패 · 키와 서비스 상태를 확인하세요." },
      502,
    );
  }
}
