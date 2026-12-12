import { getLocale, getTranslations } from "next-intl/server";
import { ResendConsentForm } from "@/components/account-forms";
import { LogoutButtons, PublicShell } from "@/components/shell";
import { PageTitle } from "@/components/ui";
import { redirect } from "@/i18n/routing";
import { getSession } from "@/lib/auth";

export default async function PendingPage() {
  const session = await getSession();
  const status = session?.profile.status;
  if (!status || status === "active") return redirect({ href: "/go", locale: await getLocale() });
  const t = await getTranslations("pending");
  return (
    <PublicShell narrow>
      <PageTitle title={t("title")} />
      <p className="mb-6">{t(status)}</p>
      {status === "pending_parent" ? <ResendConsentForm /> : null}
      <div className="mt-8">
        <LogoutButtons />
      </div>
    </PublicShell>
  );
}
