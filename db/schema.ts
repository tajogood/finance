import {
  integer,
  sqliteTable,
  text,
  primaryKey,
} from "drizzle-orm/sqlite-core";
export const models = sqliteTable(
  "models",
  {
    owner: text().notNull(),
    id: text().notNull(),
    version: integer().notNull(),
    updated: integer().notNull(),
    data: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.id] })],
);
export const teams = sqliteTable("teams", {
  id: text().primaryKey(),
  name: text().notNull(),
  admin: text().notNull(),
});
export const members = sqliteTable(
  "members",
  { team: text().notNull(), email: text().notNull(), role: text().notNull() },
  (t) => [primaryKey({ columns: [t.team, t.email] })],
);
export const market = sqliteTable("market", {
  id: text().primaryKey(),
  updated: integer().notNull(),
  data: text().notNull(),
});
export const following = sqliteTable(
  "following",
  {
    owner: text().notNull(),
    code: text().notNull(),
    name: text().notNull(),
    seen: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.code] })],
);
export const workspaceHistory = sqliteTable(
  "workspace_history",
  {
    owner: text().notNull(),
    seq: integer().notNull(),
    updated: integer().notNull(),
    payload: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.seq] })],
);
