import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/shell";
import { PageTitle, buttonClass } from "@/components/ui";
import { Link } from "@/i18n/routing";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <PublicShell>
      <PageTitle title={t("notFound")} />
      <Link href="/" className={buttonClass("secondary")}>
        {t("toHome")}
      </Link>
    </PublicShell>
  );
}
