import { env } from "cloudflare:workers";
import { Unzip, UnzipInflate } from "fflate";
import { dart } from "../connect/dart";
import { getChatGPTUser } from "../../chatgpt-auth";
import companies from "../../krx.json";
export const dynamic = "force-dynamic";
const krx: Record<string, string[]> = companies;
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const db = () => env.DB!;
const age = 3600000;
const write = (id: string, data: unknown) =>
  db()
    .prepare("INSERT OR REPLACE INTO market (id,updated,data) VALUES (?,?,?)")
    .bind(id, Date.now(), JSON.stringify(data));
async function read(id: string) {
  const row = await db()
    .prepare("SELECT * FROM market WHERE id=?")
    .bind(id)
    .first<{ data: string; updated: number }>();
  return row && { time: row.updated, value: JSON.parse(row.data) };
}
async function remote(path: string, params: Record<string, string>) {
  const key = env.DART_API_KEY;
  if (!key) throw Error("DART 키 확인 필요");
  const r = await fetch(
    "https://opendart.fss.or.kr/api/" +
      path +
      ".json?" +
      new URLSearchParams({ crtfc_key: key.trim(), ...params })
        .toString()
        .replaceAll("%2C", ","),
    {
      headers: {
        Accept: "application/json, */*",
        "User-Agent": "LarixFinance/1.0",
      },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!r.ok) {
    const where = (r.headers.get("location") || "")
      .split("?")[0]
      .replaceAll(key.trim(), "")
      .replace(/[a-zA-Z0-9]{28,}/g, "")
      .slice(0, 65);
    throw Error("DART HTTP " + r.status + " " + where);
  }
  const data = (await r.json()) as any;
  if (data.status === "013") return [];
  if (data.status !== "000" || !Array.isArray(data.list))
    throw Error("DART 조회 오류 " + String(data.status).slice(0, 3));
  return data.list;
}
type Listed = { code: string; name: string; stock: string; industry: string };
async function directory() {
  try {
    return await refreshDirectory();
  } catch (e) {
    const cached = await read("directory");
    if (cached) return cached.value;
    throw e;
  }
}
async function refreshDirectory() {
  const old = await read("directory");
  if (old && Date.now() - old.time < 7 * 24 * age) return old.value;
  const bytes = new Uint8Array(
    await (await dart("index", "", "", "")).arrayBuffer(),
  );
  let rest = "",
    chunk = "",
    count = 0;
  const listed: Listed[] = [],
    chunks: string[] = [];
  const dec = new TextDecoder();
  const unzip = new Unzip((file) => {
    file.ondata = (err, b, final) => {
      if (err) throw err;
      rest += dec.decode(b, { stream: !final });
      let i = rest.lastIndexOf("</list>");
      if (i < 0) return;
      const s = rest.slice(0, i + 7);
      rest = rest.slice(i + 7);
      for (const m of s.matchAll(
        /<corp_code>(\d{8})<\/corp_code>\s*<corp_name>([^<]*)<\/corp_name>[\s\S]*?<stock_code>([^<]*)<\/stock_code>/g,
      )) {
        const code = m[1],
          name = m[2]
            .replaceAll("&amp;", "&")
            .replace(/[|\n\r]/g, " ")
            .trim(),
          stock = m[3].trim();
        if (stock && krx[stock])
          listed.push({ code, name, stock, industry: krx[stock][2] });
        chunk += code + "|" + stock + "|" + name + "\n";
        count++;
        if (chunk.length > 230000) {
          chunks.push(chunk);
          chunk = "";
        }
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for (let j = 0; j < bytes.length; j += 8192)
    unzip.push(bytes.subarray(j, j + 8192), j + 8192 >= bytes.length);
  if (chunk) chunks.push(chunk);
  if (!listed.length || !count || (old && count < old.value.count * 0.9))
    throw Error("DART 기업목록 검증 실패");
  listed.sort((a, b) => a.stock.localeCompare(b.stock));
  const version = Date.now(),
    meta = { count, listed, version, parts: chunks.length };
  await db().batch([
    ...chunks.map((c, i) => write("dir" + i, c)),
    write("directory", meta),
  ]);
  return meta;
}
type Metrics = Record<string, number>;
async function collect(
  meta: { listed: Listed[]; version: number },
  year: string,
) {
  const size = 60,
    total = Math.ceil(meta.listed.length / size),
    prefix = "fund" + year + "-";
  const have = await db()
    .prepare("SELECT id FROM market WHERE id LIKE ? AND updated>=?")
    .bind(prefix + "%", meta.version)
    .all<{ id: string }>();
  const done = new Set(have.results.map((r) => r.id));
  const todo = Array.from({ length: total }, (_, i) => i)
    .filter((i) => !done.has(prefix + i))
    .slice(0, 3);
  for (const i of todo) {
    const group = meta.listed.slice(i * size, (i + 1) * size);
    const multi = (v: Listed[]) =>
      remote("fnlttMultiAcnt", {
        corp_code: v.map((x) => x.code).join(","),
        bsns_year: year,
        reprt_code: "11011",
      });
    let items: any[] = [];
    try {
      items = await multi(group);
    } catch (err) {
      if (!String(err).includes("HTTP 30")) throw err;
      for (let j = 0; j < group.length; j += 15)
        items.push(...(await multi(group.slice(j, j + 15))));
    }
    const map: Record<string, Metrics> = {};
    for (const a of items) {
      if (
        !/^\d{8}$/.test(a.corp_code) ||
        !["CFS", "OFS"].includes(a.fs_div) ||
        (a.currency && a.currency !== "KRW")
      )
        continue;
      const field = (
        {
          매출액: "sales",
          영업수익: "sales",
          영업이익: "op",
          영업이익손실: "op",
          자본총계: "equity",
          부채총계: "debt",
          당기순이익: "net",
          당기순이익손실: "net",
        } as Record<string, string>
      )[String(a.account_nm).replace(/[^가-힣]/g, "")];
      if (!field) continue;
      const m = (map[a.corp_code + a.fs_div] ??= {});
      for (const [key, v] of [
        [field, a.thstrm_amount],
        ["prior", field === "sales" ? a.frmtrm_amount : null],
      ]) {
        const n = String(v ?? "")
          .replaceAll(",", "")
          .trim();
        if (n && Number.isFinite(+n)) m[key] = +n / 1e8;
      }
    }
    await write(prefix + i, { version: meta.version, map }).run();
  }
  return {
    total,
    done:
      total -
      Array.from({ length: total }, (_, i) => i).filter(
        (i) => !done.has(prefix + i),
      ).length +
      todo.length,
  };
}
const date = (offset: number) =>
  new Date(Date.now() + 9 * age - offset * 86400000)
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");
async function monitor() {
  const { results } = await db()
    .prepare("SELECT DISTINCT code FROM following ORDER BY code LIMIT 40")
    .all<{ code: string }>();
  let refreshed = 0,
    failed = 0;
  for (const { code } of results) {
    const old = await read("news" + code);
    if (old && Date.now() - old.time < age / 4) continue;
    try {
      const list = await remote("list", {
        corp_code: code,
        bgn_de: date(30),
        end_de: date(0),
        page_count: "100",
      });
      const news = list
        .filter((x: any) => /^\d{14}$/.test(x.rcept_no))
        .map((x: any) => ({
          id: x.rcept_no,
          title: String(x.report_nm).slice(0, 180),
          date: x.rcept_dt,
          first:
            old?.value.find((v: any) => v.id === x.rcept_no)?.first ||
            Date.now(),
        }));
      await write("news" + code, news).run();
      refreshed++;
    } catch {
      failed++;
    }
  }
  return { checked: results.length, refreshed, failed };
}
async function status(year: string) {
  const m = await read("directory");
  const r = await db()
    .prepare("SELECT count(*) as n FROM market WHERE id LIKE ? AND updated>=?")
    .bind("fund" + year + "-%", m?.time ? m.value.version : 0)
    .first<{ n: number }>();
  return {
    year,
    count: m?.value.count || 0,
    listed: m?.value.listed.length || 0,
    updated: m?.time,
    done: r?.n || 0,
    total: Math.ceil((m?.value.listed.length || 0) / 60),
  };
}
export async function POST(req: Request) {
  if (
    req.headers.get("x-larix") !== "1" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({}, 403);
  try {
    const { action, code, name, year = "2025" } = (await req.json()) as any;
    if (!/^202[345]$/.test(String(year))) return reply({}, 400);
    // Owner-private dispatch protects these fixed public-data maintenance calls. Never return user records here.
    if (action === "sync" && !(await getChatGPTUser())) return reply({}, 403);
    if (action === "sync") {
      const m = await directory();
      return reply({
        count: m.count,
        listed: m.listed.length,
        ...(await collect(m, String(year))),
      });
    }
    if (action === "health") {
      const a = await status(String(year));
      const res = await db()
        .prepare("SELECT data FROM market WHERE id LIKE ? AND updated>=?")
        .bind("fund" + year + "-%", a.updated || 0)
        .all<{ data: string }>();
      const keys = res.results.flatMap((x) =>
        Object.entries(JSON.parse(x.data).map)
          .filter(([, m]: any) => m.sales != null)
          .map(([k]) => k),
      );
      return reply({
        ...a,
        withSales: new Set(keys.map((x) => x.slice(0, 8))).size,
        connected: keys.filter((x) => x.endsWith("CFS")).length,
      });
    }
    if (action === "poll") return reply(await monitor());
    const user = await getChatGPTUser();
    if (!user) return reply({}, 401);
    if (action === "directory") {
      const m = await directory();
      const parts = await db().batch(
        m.parts
          ? Array.from({ length: m.parts }, (_, i) =>
              db()
                .prepare("SELECT data FROM market WHERE id=?")
                .bind("dir" + i),
            )
          : [],
      );
      return new Response(
        parts
          .map((x) => JSON.parse((x.results[0] as { data: string }).data))
          .join(""),
        {
          headers: {
            "Content-Type": "text/plain;charset=utf-8",
            "Cache-Control": "private,max-age=3600",
          },
        },
      );
    }
    if (action === "market") {
      const meta = await directory();
      const { results } = await db()
        .prepare("SELECT data FROM market WHERE id LIKE ? AND updated>=?")
        .bind("fund" + year + "-%", meta.version)
        .all<{ data: string }>();
      const all = Object.assign(
        {},
        ...results.map((x) => JSON.parse(x.data).map),
      );
      return reply({
        ...(await status(String(year))),
        rows: meta.listed.map((x: Listed) => ({
          ...x,
          CFS: all[x.code + "CFS"],
          OFS: all[x.code + "OFS"],
        })),
      });
    }
    if (["add", "remove", "seen"].includes(action) && /^\d{8}$/.test(code)) {
      if (action === "add") {
        if (!name || typeof name !== "string" || name.length > 150)
          return reply({}, 400);
        const n = await db()
          .prepare("SELECT count(distinct code) n FROM following")
          .first<{ n: number }>();
        if ((n?.n || 0) >= 40)
          return reply({ error: "관심기업 한도 40개" }, 400);
        await db()
          .prepare("INSERT OR IGNORE INTO following VALUES (?,?,?,0)")
          .bind(user.userId, code, name)
          .run();
        await monitor();
      } else if (action === "remove")
        await db()
          .prepare("DELETE FROM following WHERE owner=? AND code=?")
          .bind(user.userId, code)
          .run();
      else
        await db()
          .prepare("UPDATE following SET seen=? WHERE owner=? AND code=?")
          .bind(Date.now(), user.userId, code)
          .run();
    }
    const { results } = await db()
      .prepare(
        "SELECT f.*,m.updated,m.data FROM following f LEFT JOIN market m ON m.id='news'||f.code WHERE owner=?",
      )
      .bind(user.userId)
      .all<any>();
    return reply({
      items: results.map((x) => ({
        code: x.code,
        name: x.name,
        seen: x.seen,
        updated: x.updated,
        news: JSON.parse(x.data || "[]"),
      })),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return reply(
      {
        error: msg.startsWith("DART ")
          ? msg.slice(0, 80)
          : "시장 데이터 처리 실패 · 잠시 후 다시 조회하세요.",
      },
      502,
    );
  }
}
