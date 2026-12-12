import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/shell";
import { Notice, PageTitle } from "@/components/ui";

export default async function TermsPage() {
  const t = await getTranslations("terms");
  return (
    <PublicShell>
      <PageTitle title={t("title")} />
      <Notice tone="wait">{t("draft")}</Notice>
    </PublicShell>
  );
}
