import { goodSeries } from "../../periods";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "@/db";
import { workspaceHistory as h } from "@/db/schema";
import { eq, and, desc, lte } from "drizzle-orm";
import { initial, type Model } from "../../model";
import { validDocs } from "../../reconcile";
import { validEvidence } from "../../evidence";
import { validQuality } from "../../quality";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const limit = 30;
const strings = (r: string[], n: number) =>
  Array.isArray(r) && r.length === n && r.every((x) => typeof x === "string");
function draft(d: Model) {
  const p = d.plan;
  return (
    goodSeries(d.series) &&
    Object.entries(initial()).every(
      ([k, v]) => k === "series" || typeof d[k as keyof Model] === typeof v,
    ) &&
    Number.isInteger(d.year) &&
    strings(d.deal, 5) &&
    Array.isArray(d.history) &&
    d.history.length === 2 &&
    d.history.every((r) => strings(r, 3)) &&
    Array.isArray(d.params) &&
    d.params.length === 6 &&
    d.params.every((r) => strings(r, 5)) &&
    d.answers &&
    !Array.isArray(d.answers) &&
    Object.values(d.answers).every((x) => typeof x === "string") &&
    validDocs(d.docs) &&
    validQuality(d.quality) &&
    (!d.evidence || validEvidence(d.evidence)) &&
    (!p ||
      (typeof p.sales === "string" &&
        typeof p.cost === "string" &&
        Array.isArray(p.rows) &&
        p.rows.length <= 24 &&
        p.rows.every(
          (r) =>
            typeof r.name === "string" &&
            typeof r.expression === "string" &&
            strings(r.values, 5),
        )))
  );
}
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return reply({}, 401);
  const rows = await getDb()
    .select({ seq: h.seq, updated: h.updated, payload: h.payload })
    .from(h)
    .where(eq(h.owner, user.userId))
    .orderBy(desc(h.seq))
    .limit(limit);
  return reply(
    rows.map(({ seq, updated, payload }) => ({
      seq,
      updated,
      state: JSON.parse(payload),
    })),
  );
}
export async function POST(req: Request) {
  const user = await getChatGPTUser();
  if (!user) return reply({}, 401);
  if (
    req.headers.get("x-larix") !== "1" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({}, 403);
  const raw = await req.text();
  if (raw.length > 120000) return reply({}, 413);
  let seq: number, payload: string;
  try {
    const { base, state: s } = JSON.parse(raw);
    if (
      !Number.isSafeInteger(base) ||
      base < 0 ||
      !Number.isSafeInteger(base + 1) ||
      !Number.isInteger(s.tab) ||
      s.tab < 0 ||
      s.tab > 10 ||
      typeof s.pro !== "boolean" ||
      !(
        s.id === null ||
        (typeof s.id === "string" && Number.isSafeInteger(s.version))
      ) ||
      !draft(s.data)
    )
      return reply({}, 400);
    seq = base + 1;
    payload = JSON.stringify(s);
  } catch {
    return reply({}, 400);
  }
  const owner = user.userId,
    db = getDb(),
    updated = Date.now();
  const [last] = await db
    .select({ seq: h.seq })
    .from(h)
    .where(eq(h.owner, owner))
    .orderBy(desc(h.seq))
    .limit(1);
  if ((last?.seq ?? 0) !== seq - 1) return reply({}, 409);
  const [saved] = await db
    .insert(h)
    .values({ owner, seq, updated, payload })
    .onConflictDoNothing()
    .returning({ seq: h.seq, updated: h.updated });
  if (!saved) return reply({}, 409);
  if (seq > limit)
    await db.delete(h).where(and(eq(h.owner, owner), lte(h.seq, seq - limit)));
  return reply(saved);
}
