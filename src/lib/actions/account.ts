"use server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/routing";
import { getSession } from "@/lib/auth";
import { sendConsentEmail } from "@/lib/consent";
import { env } from "@/lib/env";
import { errorCode, inviteState, isMinor } from "@/lib/rules";
import { serverClient, userClient } from "@/lib/supabase";

export type FormState = { error?: string; ok?: boolean; minor?: boolean; email?: string } | undefined;

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const emailSchema = z.email();

async function logAuth(action: string, user: string | null, email?: string) {
  const { error } = await serverClient().rpc("log_auth_event", { p_action: action, p_user: user, p_email: email ?? null });
  if (error) console.error("audit failed", action, error.message);
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email").toLowerCase();
  const { data: blocked, error: checkFailed } = await serverClient().rpc("login_blocked", { p_email: email });
  if (checkFailed) return { error: "generic" };
  if (blocked) {
    await logAuth("auth.login_blocked", null, email);
    return { error: "login_blocked" };
  }
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) {
    if (error.code === "email_not_confirmed") return { error: "email_not_confirmed" };
    if (error.code !== "invalid_credentials") return { error: "generic" };
    await logAuth("auth.login_failed", null, email);
    return { error: "invalid_credentials" };
  }
  await logAuth("auth.login", data.user.id);
  return redirect({ href: "/go", locale: await getLocale() });
}

export async function logout(form: FormData) {
  const everywhere = form.get("scope") === "global";
  const supabase = await userClient();
  if (everywhere) {
    const { data } = await supabase.auth.getUser();
    if (data.user) await logAuth("auth.logout_all", data.user.id);
  }
  await supabase.auth.signOut({ scope: everywhere ? "global" : "local" });
  redirect({ href: "/login", locale: await getLocale() });
}

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email").toLowerCase();
  if (!emailSchema.safeParse(email).success) return { error: "email_invalid" };
  const supabase = await userClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl()}/auth/callback?next=/${await getLocale()}/reset-password` });
  return { ok: true }; // same answer whether or not the address is registered
}

export async function resetPassword(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 10) return { error: "weak_password" };
  if (password !== form.get("confirm")) return { error: "password_mismatch" };
  const supabase = await userClient();
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) {
    const known = ["weak_password", "same_password"].includes(error.code ?? "");
    return { error: known ? error.code : "reset_expired" };
  }
  await logAuth("auth.password_changed", data.user.id);
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true };
}

const signupSchema = z.object({
  token: z.string().min(1),
  full_name: z.string().trim().min(2, "name_required").max(120, "name_required"),
  email: z.string().trim().toLowerCase().pipe(z.email("email_invalid")),
  password: z.string().min(10, "weak_password").max(72, "weak_password"),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "birth_date_required").optional(),
  parent_email: z.string().trim().toLowerCase().optional(),
  terms: z.literal("on", "terms_required"),
});

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues.find((i) => /^[a-z_]+$/.test(i.message))?.message ?? "generic" };
  const v = parsed.data;

  // Checked here for a clear message; the database enforces it all again on signup.
  const supabase = await userClient();
  const { data: rows } = await supabase.rpc("get_invite", { p_token: v.token });
  const invite = rows?.[0];
  if (!invite) return { error: "invite_invalid" };
  const state = inviteState(invite);
  if (state !== "valid") return { error: state === "revoked" ? "invite_invalid" : `invite_${state}` };
  const student = invite.role === "student";
  if (student && !v.birth_date) return { error: "birth_date_required" };
  const minor = student && isMinor(v.birth_date!);
  if (minor && (!emailSchema.safeParse(v.parent_email).success || v.parent_email === v.email)) return { error: "parent_email_required" };

  const locale = await getLocale();
  const { data, error } = await supabase.auth.signUp({
    email: v.email,
    password: v.password,
    options: {
      emailRedirectTo: `${env.siteUrl()}/auth/callback?next=/${locale}/go`,
      data: {
        invite_token: v.token, full_name: v.full_name, locale, terms_accepted: true,
        birth_date: student ? v.birth_date : null, parent_email: minor ? v.parent_email : null,
      },
    },
  });
  if (error) return { error: error.code === "weak_password" ? "weak_password" : errorCode(error.message) };
  // An address that already exists comes back without identities. The answer is the same as for a
  // new one, so the form cannot be used to find out who is registered.
  const isNew = !!data.user?.identities?.length;
  if (isNew && minor) await sendConsentEmail(data.user!.id);
  return { ok: true, minor, email: v.email };
}

export async function resendConsent(): Promise<FormState> {
  const session = await getSession();
  if (session?.profile.status !== "pending_parent") return { error: "forbidden" };
  const error = await sendConsentEmail(session.profile.id);
  return error ? { error } : { ok: true };
}

export async function signConsent(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await userClient();
  const { error } = await supabase.rpc("sign_consent", {
    p_token: text(form, "token"), p_name: text(form, "parent_name"), p_signature: text(form, "signature"),
  });
  return error ? { error: errorCode(error.message) } : { ok: true };
}

export async function revokeConsent(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await userClient();
  const { error } = await supabase.rpc("revoke_consent", { p_token: text(form, "token") });
  return error ? { error: errorCode(error.message) } : { ok: true };
}
