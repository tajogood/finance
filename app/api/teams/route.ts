import { getChatGPTUser } from "../../chatgpt-auth";
import { teams, members } from "@/db/schema";
import { getDb } from "@/db";
import { and, eq, or } from "drizzle-orm";
export const dynamic = "force-dynamic";
const reply = (v: unknown, status = 200) =>
  Response.json(v, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return reply({}, 401);
  const db = getDb();
  const rows = await db
    .select()
    .from(teams)
    .leftJoin(
      members,
      and(
        eq(teams.id, members.team),
        eq(members.email, user.email.toLowerCase()),
      ),
    )
    .where(
      or(
        eq(teams.admin, user.userId),
        eq(members.email, user.email.toLowerCase()),
      ),
    );
  return reply(
    await Promise.all(
      rows.map(async (r) => ({
        id: r.teams.id,
        name: r.teams.name,
        role: r.teams.admin === user.userId ? "admin" : r.members?.role,
        people:
          r.teams.admin === user.userId
            ? await db
                .select()
                .from(members)
                .where(eq(members.team, r.teams.id))
            : [],
      })),
    ),
  );
}
export async function POST(req: Request) {
  const user = await getChatGPTUser();
  if (
    !user ||
    req.headers.get("x-larix") !== "1" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({}, 403);
  const { name, id, email, role } = (await req.json()) as Record<
    string,
    string
  >;
  const db = getDb();
  if (!id && typeof name === "string" && name.trim() && name.length <= 60) {
    const key = crypto.randomUUID();
    await db.insert(teams).values({ id: key, name, admin: user.userId });
    return reply({ id: key });
  }
  if (
    !id ||
    typeof email !== "string" ||
    email.length > 200 ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    email.toLowerCase() === user.email.toLowerCase()
  )
    return reply({}, 400);
  const [team] = await db
    .select()
    .from(teams)
    .where(and(eq(teams.id, id), eq(teams.admin, user.userId)));
  if (!team) return reply({}, 403);
  const e = email.toLowerCase();
  if (role === "remove")
    await db
      .delete(members)
      .where(and(eq(members.team, id), eq(members.email, e)));
  else if (["viewer", "editor"].includes(role))
    await db
      .insert(members)
      .values({ team: id, email: e, role })
      .onConflictDoUpdate({
        target: [members.team, members.email],
        set: { role },
      });
  else return reply({}, 400);
  return reply({ ok: true });
}
