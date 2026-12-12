import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

// The parts of Supabase the migrations rely on, including its permissive default grants.
const SUPABASE_STUB = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema extensions; create extension pgcrypto schema extensions;
  set search_path = "$user", public, extensions;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique not null, raw_user_meta_data jsonb);
  create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export async function createDb() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_STUB);
  const dir = path.resolve(__dirname, "../supabase/migrations");
  for (const file of readdirSync(dir).sort()) await db.exec(readFileSync(path.join(dir, file), "utf8"));
  return db;
}

export type Who = { role: "anon" } | { role: "service_role" } | { role: "authenticated"; id: string; aal?: "aal1" | "aal2" };
export const anon: Who = { role: "anon" };
export const server: Who = { role: "service_role" };
/** Signed in, second factor passed. */
export const as = (id: string): Who => ({ role: "authenticated", id, aal: "aal2" });

/** Runs a query the way PostgREST does: as the caller's database role, with their token claims. */
export function run<T = Record<string, unknown>>(db: PGlite, who: Who, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx: Transaction) => {
    const jwt = who.role === "authenticated" ? JSON.stringify({ sub: who.id, aal: who.aal }) : "";
    await tx.query("select set_config('request.jwt', $1, true)", [jwt]);
    await tx.exec(`set local role ${who.role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

export async function signUp(db: PGlite, email: string, meta: Record<string, unknown>) {
  const { rows } = await db.query<{ id: string }>("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [
    email,
    JSON.stringify(meta),
  ]);
  return rows[0].id;
}
