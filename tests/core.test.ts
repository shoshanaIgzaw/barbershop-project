import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { anon, as, createDb, run, server, signUp } from "./db";

const SIGNATURE = "data:image/png;base64,AAAA";
const yearsAgo = (n: number) => `${new Date().getFullYear() - n}-01-01`;

let db: PGlite;
let admin: string, barber: string, otherBarber: string, adult: string, minor: string, otherStudent: string;
let seq = 0;

async function invite(by: string, role: string, opts: { uses?: number | null; expires?: string | null } = {}) {
  const [{ id }] = await run<{ id: string }>(db, as(by), "select create_invite($1, 'test', $2, $3) id", [role, opts.uses ?? null, opts.expires ?? null]);
  const [{ token }] = await run<{ token: string }>(db, as(by), "select token from invites where id = $1", [id]);
  return { id, token };
}
async function join(by: string, role: string, meta: Record<string, unknown> = {}, token?: string) {
  token ??= (await invite(by, role)).token;
  return signUp(db, `user${++seq}@example.com`, { full_name: `Test User${seq}`, invite_token: token, terms_accepted: true, birth_date: yearsAgo(30), ...meta });
}
const status = async (id: string) => (await db.query<{ status: string }>("select status from profiles where id = $1", [id])).rows[0].status;
const consentLink = async (id: string) => (await run<{ token: string }>(db, server, "select * from issue_consent_link($1)", [id]))[0].token;

beforeAll(async () => {
  db = await createDb();
  await db.exec("insert into admin_bootstrap values ('admin@example.com')");
  admin = await signUp(db, "admin@example.com", { full_name: "Main Admin" });
  barber = await join(admin, "barber");
  otherBarber = await join(admin, "barber");
  adult = await join(barber, "student");
  minor = await join(barber, "student", { birth_date: yearsAgo(15), parent_email: "parent@example.com" });
  otherStudent = await join(otherBarber, "student");
});

describe("invite-only signup (16.1)", () => {
  it("nobody signs up without an invite, and the admin slot works once", async () => {
    await expect(signUp(db, "stranger@example.com", {})).rejects.toThrow("invite_required");
    await db.exec("insert into admin_bootstrap values ('second@example.com')");
    await expect(signUp(db, "second@example.com", {})).rejects.toThrow("invite_required");
  });
  it("single-use, expired and revoked links are refused", async () => {
    const single = await invite(barber, "student", { uses: 1 });
    await join(barber, "student", {}, single.token);
    await expect(join(barber, "student", {}, single.token)).rejects.toThrow("invite_used");
    const old = await invite(barber, "student", { expires: "2020-01-01" });
    await expect(join(barber, "student", {}, old.token)).rejects.toThrow("invite_expired");
    const gone = await invite(barber, "student");
    await run(db, as(barber), "select revoke_invite($1)", [gone.id]);
    await expect(join(barber, "student", {}, gone.token)).rejects.toThrow("invite_invalid");
  });
  it("terms and birth date are required; a client cannot choose its role", async () => {
    await expect(join(barber, "student", { terms_accepted: false })).rejects.toThrow("terms_required");
    await expect(join(barber, "student", { birth_date: "nope" })).rejects.toThrow("birth_date_required");
    const id = await join(barber, "student", { role: "admin" });
    expect((await db.query<{ role: string }>("select role from profiles where id = $1", [id])).rows[0].role).toBe("student");
  });
  it("barbers invite only students, admins only staff, students nobody", async () => {
    await expect(invite(barber, "barber")).rejects.toThrow("forbidden");
    await expect(invite(admin, "student")).rejects.toThrow("forbidden");
    await expect(invite(adult, "student")).rejects.toThrow("forbidden");
  });
});

describe("minors (5.9)", () => {
  it("a parent email different from the student's is mandatory", async () => {
    await expect(join(barber, "student", { birth_date: yearsAgo(15) })).rejects.toThrow("parent_email_required");
  });
  it("sign opens the account, revoke freezes it, and an admin cannot skip the parent", async () => {
    expect(await status(minor)).toBe("pending_parent");
    await run(db, as(admin), "select admin_set_status($1, 'active', 'please open')", [minor]);
    expect(await status(minor)).toBe("pending_parent");

    const token = await consentLink(minor);
    await expect(consentLink(minor)).rejects.toThrow("wait_before_resend");
    await expect(run(db, anon, "select sign_consent($1, 'Parent', '')", [token])).rejects.toThrow("signature_required");
    await run(db, anon, "select sign_consent($1, 'Parent Name', $2)", [token, SIGNATURE]);
    expect(await status(minor)).toBe("active");

    await run(db, anon, "select revoke_consent($1)", [token]);
    expect(await status(minor)).toBe("consent_revoked");
    await expect(run(db, anon, "select sign_consent($1, 'Parent Name', $2)", [token, SIGNATURE])).rejects.toThrow("consent_revoked");

    const [{ s }] = await run<{ s: string }>(db, as(admin), "select admin_set_status($1, 'active', 'parent asked') s", [minor]);
    expect(s).toBe("pending_parent");
    await run(db, anon, "select sign_consent($1, 'Parent Name', $2)", [await consentLink(minor), SIGNATURE]);
    expect(await status(minor)).toBe("active");
  });
  it("the student cannot reach the consent record or create the parent's link", async () => {
    await expect(run(db, as(minor), "select * from parental_consents")).rejects.toThrow("permission denied");
    await expect(run(db, as(minor), "select * from issue_consent_link($1)", [minor])).rejects.toThrow("permission denied");
  });
  it("a parent's signature does not lift a suspension", async () => {
    const kid = await join(barber, "student", { birth_date: yearsAgo(14), parent_email: "p2@example.com" });
    const token = await consentLink(kid);
    await run(db, as(admin), "select admin_set_status($1, 'suspended', 'abuse report')", [kid]);
    await run(db, anon, "select sign_consent($1, 'Parent Name', $2)", [token, SIGNATURE]);
    expect(await status(kid)).toBe("suspended");
  });
});

describe("who sees what (3)", () => {
  const visible = async (id: string) => (await run<{ id: string }>(db, as(id), "select id from profiles")).map((r) => r.id);

  it("barbers see themselves and their own students; students see themselves and their barber", async () => {
    const mine = await visible(barber);
    expect(mine).toEqual(expect.arrayContaining([barber, adult, minor]));
    expect(mine).not.toContain(otherStudent);
    expect(mine).not.toContain(admin);
    expect((await visible(adult)).sort()).toEqual([adult, barber].sort());
  });
  it("a visitor sees nothing", async () => {
    for (const t of ["profiles", "invites", "barber_students", "parental_consents", "audit_log", "app_settings", "admin_bootstrap"]) {
      await expect(run(db, anon, `select * from ${t}`), t).rejects.toThrow("permission denied");
    }
  });
  it("staff without the second factor, and frozen accounts, have no access", async () => {
    const oneFactor = { role: "authenticated", id: barber, aal: "aal1" } as const;
    expect(await run(db, oneFactor, "select id from profiles")).toHaveLength(1);
    expect(await run(db, oneFactor, "select id from invites")).toHaveLength(0);
    await expect(run(db, oneFactor, "select create_invite('student', null, null, null)")).rejects.toThrow("forbidden");
    await run(db, as(admin), "select admin_set_status($1, 'suspended', 'test reason')", [otherStudent]);
    expect(await visible(otherStudent)).toEqual([otherStudent]);
    expect((await run(db, as(otherStudent), "update profiles set full_name = 'New Name' returning id")).length).toBe(0);
  });
  it("users cannot raise their own role or status", async () => {
    await expect(run(db, as(adult), "update profiles set role = 'admin'")).rejects.toThrow("permission denied");
    await expect(run(db, as(adult), "update profiles set status = 'active'")).rejects.toThrow("permission denied");
    await expect(run(db, as(adult), "select admin_set_status($1, 'removed', 'because')", [barber])).rejects.toThrow("forbidden");
    await expect(run(db, as(adult), "select * from admin_list_users()")).rejects.toThrow("forbidden");
  });
  it("an admin opens personal details only with a reason, and it is logged", async () => {
    await expect(run(db, as(admin), "select * from admin_view_user($1, '')", [adult])).rejects.toThrow("reason_required");
    const [details] = await run<{ email: string }>(db, as(admin), "select * from admin_view_user($1, 'support ticket 12')", [adult]);
    expect(details.email).toContain("@example.com");
    const log = await run<{ data: { reason: string } }>(db, as(admin), "select data from audit_log where action = 'user.details_viewed'");
    expect(log[0].data.reason).toBe("support ticket 12");
  });
});

describe("audit log and login protection (6, 16.12)", () => {
  it("nobody can write, change or delete entries", async () => {
    await expect(run(db, as(admin), "insert into audit_log (action, entity_type) values ('x', 'y')")).rejects.toThrow("permission denied");
    await expect(run(db, as(adult), "select _audit(null, 'x', 'y', 'z')")).rejects.toThrow("permission denied");
    await expect(db.query("update audit_log set action = 'x'")).rejects.toThrow("append_only");
    await expect(db.query("delete from audit_log")).rejects.toThrow("append_only");
    await expect(db.query("truncate audit_log")).rejects.toThrow("append_only");
    expect(await run(db, as(barber), "select id from audit_log")).toHaveLength(0);
  });
  it("blocks after five failures without storing the email", async () => {
    const blocked = async () => (await run<{ b: boolean }>(db, server, "select login_blocked('Victim@Example.com') b"))[0].b;
    for (let i = 0; i < 5; i++) {
      expect(await blocked()).toBe(false);
      await run(db, server, "select log_auth_event('auth.login_failed', null, 'victim@example.com')");
    }
    expect(await blocked()).toBe(true);
    const { rows } = await db.query("select 1 from audit_log where entity_id like '%victim%' or data::text like '%victim%'");
    expect(rows).toHaveLength(0);
    await expect(run(db, anon, "select log_auth_event('auth.login_failed', null, 'a@b.co')")).rejects.toThrow("permission denied");
  });
});

it("every function callable from the browser is on the reviewed list", async () => {
  const { rows } = await db.query<{ name: string }>(`select p.proname name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute') order by 1`);
  expect(rows.map((r) => r.name)).toEqual([
    "admin_list_users", "admin_set_status", "admin_view_user", "create_invite", "get_consent", "get_invite", "has_role",
    "is_linked", "revoke_consent", "revoke_invite", "sign_consent",
  ]);
});
