import "server-only";
import { cache } from "react";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/routing";
import { isConfigured } from "./env";
import { userClient } from "./supabase";

export type Role = "student" | "barber" | "admin" | "support";
export type AccountStatus = "pending_parent" | "consent_revoked" | "active" | "suspended" | "removed";
export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  status: AccountStatus;
}

export const getSession = cache(async () => {
  if (!isConfigured()) return null;
  const supabase = await userClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, status")
    .eq("id", data.user.id)
    .single<Profile>();
  return profile ? { supabase, profile } : null;
});

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** The account's finished authenticator setup, if any, and whether this sign-in passed it. */
export async function secondFactor({ supabase }: Session) {
  const [factors, level] = await Promise.all([supabase.auth.mfa.listFactors(), supabase.auth.mfa.getAuthenticatorAssuranceLevel()]);
  return { factorId: factors.data?.totp[0]?.id, passed: level.data?.currentLevel === "aal2" };
}

/** Where this person belongs right now. */
export async function homePath(): Promise<string> {
  const session = await getSession();
  if (!session) return "/login";
  if (session.profile.status !== "active") return "/pending";
  if (session.profile.role !== "student" && !(await secondFactor(session)).passed) return "/mfa";
  return `/${session.profile.role}`;
}

/** Gate for every protected page. The database enforces the same rules on the data itself. */
export async function requireRole(role: Role) {
  const path = await homePath();
  const session = await getSession();
  if (!session || path !== `/${role}`) return redirect({ href: path, locale: await getLocale() });
  return session;
}
