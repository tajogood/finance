import { env } from "cloudflare:workers";

export async function dart(
  kind: "index" | "accounts",
  code: string,
  year: string,
  basis: string,
) {
  const key = env.DART_API_KEY?.trim();
  if (!key) throw Error("DART 키가 서버에 설정되지 않았습니다.");
  const p = new URLSearchParams({ crtfc_key: key });
  if (kind === "accounts") {
    p.set("corp_code", code);
    p.set("bsns_year", year);
    p.set("reprt_code", "11011");
    p.set("fs_div", basis);
  }
  const path = kind === "index" ? "corpCode.xml" : "fnlttSinglAcntAll.json";
  const host = "https://opendart.fss.or.kr";
  async function request(endpoint: string) {
    let url = new URL("/api/" + endpoint, host);
    url.search = p.toString();
    for (let n = 0; n < 3; n++) {
      const res = await fetch(url.toString(), {
        headers: {
          Accept:
            kind === "index"
              ? "application/zip, application/octet-stream, */*"
              : "application/json, */*",
          "User-Agent": "LarixFinance/1.0",
        },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(30000),
      });
      if (![301, 302, 303, 307, 308].includes(res.status)) return res;
      const next = new URL(res.headers.get("location") || "/", url);
      if (next.origin !== host || next.pathname !== "/api/" + endpoint) {
        const reason =
          next.origin !== host
            ? "외부 도메인 이동 중단"
            : next.pathname
                .replaceAll(key!, "")
                .replace(/[0-9a-f]{30,}/gi, "")
                .slice(0, 75);
        throw Error("DART HTTP " + res.status + " · " + reason);
      }
      url = next;
    }
    throw Error("DART 반복 리디렉션");
  }
  let r: Response;
  try {
    r = await request(path);
  } catch (e) {
    if (kind === "index" || !errorText(e).includes("HTTP 30")) throw e;
    p.delete("fs_div");
    try {
      r = await request("fnlttSinglAcnt.json");
    } catch {
      throw e;
    }
  }
  if (!r.ok) throw Error("DART HTTP " + r.status);
  if (kind === "index") {
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes[0] !== 80 || bytes[1] !== 75) {
      const status = new TextDecoder()
        .decode(bytes.subarray(0, 2048))
        .match(/<status>(\d{3})<\/status>/)?.[1];
      throw Error("DART 기업 목록 오류 " + (status || ""));
    }
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, no-store",
      },
    });
  }
  const json = (await r.json()) as any;
  if (json.status !== "000") {
    const messages: Record<string, string> = {
      "010": "인증키 확인 필요",
      "011": "사용 중지된 인증키",
      "012": "접근 제한",
      "013": "공시가 없습니다. 다른 연도나 별도 재무제표를 선택하세요.",
      "020": "요청 한도 초과",
      "800": "서비스 점검 중",
    };
    const status = /^\d{3}$/.test(json.status) ? json.status : "";
    throw Error("DART " + status + " " + (messages[status] || "조회 실패"));
  }
  const rows = json.list
    .filter(
      (a: any) =>
        (!a.fs_div || a.fs_div === basis) &&
        ["IS", "CIS", "BS", "CF"].includes(a.sj_div) &&
        (!a.currency || a.currency === "KRW"),
    )
    .map((a: any) =>
      [a.account_nm, a.bfefrmtrm_amount, a.frmtrm_amount, a.thstrm_amount].map(
        (v) => String(v ?? "").replaceAll(",", ""),
      ),
    );
  return Response.json(
    { rows },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export function errorText(e: unknown) {
  return e instanceof Error && e.message.startsWith("DART ")
    ? e.message
    : "DART 연결 실패";
}
