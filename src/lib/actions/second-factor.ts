"use server";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/routing";
import { getSession } from "@/lib/auth";

type SetupState = { error?: string; setup?: { id: string; qr: string; secret: string } } | undefined;

export async function enrollSecondFactor(): Promise<SetupState> {
  const session = await getSession();
  if (!session || session.profile.role === "student") return { error: "forbidden" };
  const { mfa } = session.supabase.auth;
  const { data: factors } = await mfa.listFactors();
  if (factors?.totp.length) return { error: "forbidden" }; // already set up: verify instead
  // Clear setups that were started and never finished.
  for (const f of factors?.all ?? []) if (f.status === "unverified") await mfa.unenroll({ factorId: f.id });
  const { data, error } = await mfa.enroll({ factorType: "totp", issuer: "Barber Academy" });
  return error ? { error: "generic" } : { setup: { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

export async function verifySecondFactor(_: { error?: string } | undefined, form: FormData): Promise<{ error?: string } | undefined> {
  const session = await getSession();
  if (!session) return { error: "generic" };
  const { error } = await session.supabase.auth.mfa.challengeAndVerify({ factorId: String(form.get("factor")), code: String(form.get("code")) });
  if (error) return { error: "code_invalid" };
  return redirect({ href: form.get("next") === "reset-password" ? "/reset-password" : "/go", locale: await getLocale() });
}
