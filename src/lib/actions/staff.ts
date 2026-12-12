"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sendConsentEmail } from "@/lib/consent";
import { errorCode } from "@/lib/rules";
import { userClient } from "@/lib/supabase";
import type { FormState } from "./account";

// Permission for each action is checked by the database function it calls.

const optionalInt = (max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().positive().max(max).optional());
const inviteSchema = z.object({
  role: z.enum(["student", "barber", "support"]),
  label: z.string().trim().max(120).default(""),
  kind: z.enum(["single", "multi"]),
  max_uses: optionalInt(10_000),
  days: optionalInt(365),
});

export async function createInvite(_: FormState, form: FormData): Promise<FormState> {
  const parsed = inviteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "generic" };
  const v = parsed.data;
  const supabase = await userClient();
  const { error } = await supabase.rpc("create_invite", {
    p_role: v.role,
    p_label: v.label,
    p_max_uses: v.kind === "single" ? 1 : (v.max_uses ?? null),
    p_expires_at: v.days ? new Date(Date.now() + v.days * 86_400_000).toISOString() : null,
  });
  if (error) return { error: errorCode(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function revokeInvite(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await userClient();
  const { error } = await supabase.rpc("revoke_invite", { p_id: String(form.get("id")) });
  if (error) return { error: errorCode(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export type UserState =
  | { error?: string; notice?: "parent"; details?: { email: string; birth_date: string | null; parent_email: string | null; consent_signed_at: string | null } }
  | undefined;

export async function manageUser(_: UserState, form: FormData): Promise<UserState> {
  const user = String(form.get("user"));
  const reason = String(form.get("reason") ?? "");
  const what = String(form.get("what"));
  const supabase = await userClient();

  if (what === "view") {
    const { data, error } = await supabase.rpc("admin_view_user", { p_user: user, p_reason: reason });
    return error ? { error: errorCode(error.message) } : { details: data?.[0] };
  }
  const { data: status, error } = await supabase.rpc("admin_set_status", { p_user: user, p_status: what, p_reason: reason });
  if (error) return { error: errorCode(error.message) };
  revalidatePath("/", "layout");
  if (status !== "pending_parent") return {};
  const failed = await sendConsentEmail(user);
  return failed ? { error: failed } : { notice: "parent" };
}
