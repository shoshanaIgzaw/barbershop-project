import { getTranslations } from "next-intl/server";
import { AreaShell } from "@/components/shell";
import { PageTitle } from "@/components/ui";

export default async function SupportPage() {
  const t = await getTranslations("support");
  return (
    <AreaShell role="support">
      <PageTitle title={t("title")} />
      <p className="text-muted">{t("empty")}</p>
    </AreaShell>
  );
}
