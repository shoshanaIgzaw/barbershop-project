import { getLocale, getTranslations } from "next-intl/server";
import { SecondFactorForm } from "@/components/account-forms";
import { LogoutButtons, PublicShell } from "@/components/shell";
import { PageTitle } from "@/components/ui";
import { redirect } from "@/i18n/routing";
import { getSession, homePath, secondFactor } from "@/lib/auth";

export default async function MfaPage() {
  const path = await homePath();
  const session = await getSession();
  if (!session || path !== "/mfa") return redirect({ href: path, locale: await getLocale() });
  const t = await getTranslations("mfa");
  const { factorId } = await secondFactor(session);
  return (
    <PublicShell narrow>
      <PageTitle title={t("title")} />
      <SecondFactorForm factorId={factorId} />
      <div className="mt-8">
        <LogoutButtons />
      </div>
    </PublicShell>
  );
}
