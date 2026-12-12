import { getLocale, getTranslations } from "next-intl/server";
import { ResetPasswordForm, SecondFactorForm } from "@/components/account-forms";
import { PublicShell } from "@/components/shell";
import { PageTitle } from "@/components/ui";
import { redirect } from "@/i18n/routing";
import { getSession, secondFactor } from "@/lib/auth";

export default async function ResetPasswordPage() {
  const session = await getSession();
  if (!session) return redirect({ href: "/login?notice=reset_link", locale: await getLocale() });
  const t = await getTranslations("reset");
  // An account with a second factor must pass it before its password can change.
  const { factorId, passed } = await secondFactor(session);
  return (
    <PublicShell narrow>
      <PageTitle title={t("title")} />
      {factorId && !passed ? <SecondFactorForm factorId={factorId} next="reset-password" /> : <ResetPasswordForm />}
    </PublicShell>
  );
}
