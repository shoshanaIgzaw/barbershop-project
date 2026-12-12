import { getTranslations } from "next-intl/server";
import { RequestResetForm } from "@/components/account-forms";
import { PublicShell } from "@/components/shell";
import { PageTitle } from "@/components/ui";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("reset");
  return (
    <PublicShell narrow>
      <PageTitle title={t("requestTitle")} />
      <RequestResetForm />
    </PublicShell>
  );
}
