import { getChatGPTUser } from "../../chatgpt-auth";
import { valid } from "../../model";
import { models, teams, members } from "@/db/schema";
import { getDb } from "@/db";
import { and, desc, eq } from "drizzle-orm";
export const dynamic = "force-dynamic";
const reply = (v: unknown, status = 200) =>
  Response.json(v, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function scope(
  req: Request,
  user: { userId: string; email: string },
  write = false,
) {
  const id = new URL(req.url).searchParams.get("team");
  if (!id) return user.userId;
  const db = getDb();
  const [t] = await db.select().from(teams).where(eq(teams.id, id));
  if (!t) return null;
  if (t.admin === user.userId) return "team:" + id;
  const [m] = await db
    .select()
    .from(members)
    .where(
      and(eq(members.team, id), eq(members.email, user.email.toLowerCase())),
    );
  return m && (!write || m.role === "editor") ? "team:" + id : null;
}
export async function GET(req: Request) {
  const user = await getChatGPTUser();
  if (!user) return reply({}, 401);
  const owner = await scope(req, user);
  if (!owner) return reply({}, 403);
  const rows = await getDb()
    .select()
    .from(models)
    .where(eq(models.owner, owner))
    .orderBy(desc(models.updated));
  return reply(
    rows.map(({ id, version, updated, data }) => ({
      id,
      version,
      updated,
      data: JSON.parse(data),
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
  const input = await req.text();
  if (input.length > 54000) return reply({}, 413);
  let d;
  try {
    d = JSON.parse(input);
    if (!valid(d.data)) return reply({}, 400);
  } catch {
    return reply({}, 400);
  }
  const db = getDb(),
    owner = await scope(req, user, true),
    updated = Date.now(),
    data = JSON.stringify(d.data);
  if (!owner) return reply({}, 403);
  if (!d.id) {
    const id = crypto.randomUUID();
    await db.insert(models).values({ owner, id, updated, version: 1, data });
    return reply({ id, version: 1, updated });
  }
  if (typeof d.id !== "string" || !Number.isSafeInteger(d.version))
    return reply({}, 400);
  const match = and(
    eq(models.owner, owner),
    eq(models.id, d.id),
    eq(models.version, d.version),
  );
  const rows = await db
    .update(models)
    .set({ version: d.version + 1, updated, data })
    .where(match)
    .returning({
      id: models.id,
      version: models.version,
      updated: models.updated,
    });
  return rows.length ? reply(rows[0]) : reply({}, 409);
}
