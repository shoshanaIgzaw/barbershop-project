import { getTranslations } from "next-intl/server";
import { RegisterForm } from "@/components/account-forms";
import { PublicShell } from "@/components/shell";
import { isConfigured } from "@/lib/env";
import { inviteState } from "@/lib/rules";
import { userClient } from "@/lib/supabase";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  if (!isConfigured()) return <PublicShell narrow>{null}</PublicShell>;
  const { token } = await params;
  const t = await getTranslations("signup");
  const { data, error } = await (await userClient()).rpc("get_invite", { p_token: token });
  if (error) throw new Error(error.message);
  const invite = data?.[0];
  const state = invite ? inviteState(invite) : "revoked";
  return (
    <PublicShell narrow>
      <RegisterForm
        token={token}
        student={invite?.role === "student"}
        title={invite ? t(invite.role, { name: invite.inviter }) : ""}
        problem={state === "valid" ? undefined : state === "revoked" ? "invite_invalid" : `invite_${state}`}
      />
    </PublicShell>
  );
}
