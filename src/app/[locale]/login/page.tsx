import { getLocale, getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/account-forms";
import { PublicShell } from "@/components/shell";
import { Notice, PageTitle } from "@/components/ui";
import { redirect } from "@/i18n/routing";
import { getSession } from "@/lib/auth";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (await getSession()) redirect({ href: "/go", locale: await getLocale() });
  const { notice } = await searchParams;
  const t = await getTranslations("login");
  return (
    <PublicShell narrow>
      <PageTitle title={t("title")} />
      {notice === "confirm_link" || notice === "reset_link" ? (
        <div className="mb-4">
          <Notice tone="wait">{t(`notice_${notice}`)}</Notice>
        </div>
      ) : null}
      <LoginForm />
      <p className="mt-6 text-sm text-muted">{t("inviteOnly")}</p>
    </PublicShell>
  );
}
