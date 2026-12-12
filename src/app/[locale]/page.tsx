import { getTranslations } from "next-intl/server";
import { PublicShell } from "@/components/shell";

export default async function HomePage() {
  const t = await getTranslations("home");
  return (
    <PublicShell>
      <section className="flex max-w-2xl flex-col gap-5">
        <h1 className="text-4xl leading-tight font-bold text-balance sm:text-5xl">{t("title")}</h1>
        <p className="text-lg text-pretty text-muted">{t("lead")}</p>
        <p className="border-s-2 border-gold ps-4">{t("invited")}</p>
      </section>

      <section className="mt-16">
        <h2 className="mb-6 text-2xl font-semibold">{t("howTitle")}</h2>
        <dl className="grid gap-8 sm:grid-cols-2">
          <div>
            <dt className="mb-1 font-semibold text-gold">{t("barber")}</dt>
            <dd className="text-pretty">{t("barberBody")}</dd>
          </div>
          <div>
            <dt className="mb-1 font-semibold text-ai">{t("ai")}</dt>
            <dd className="text-pretty">{t("aiBody")}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-16 border-t border-line pt-10">
        <h2 className="mb-6 text-2xl font-semibold">{t("tracksTitle")}</h2>
        <dl className="grid gap-8 sm:grid-cols-2">
          <div>
            <dt className="mb-1 font-semibold">{t("personal")}</dt>
            <dd className="text-pretty text-muted">{t("personalBody")}</dd>
          </div>
          <div>
            <dt className="mb-1 font-semibold">{t("pro")}</dt>
            <dd className="text-pretty text-muted">{t("proBody")}</dd>
          </div>
        </dl>
        <p className="mt-8 text-sm text-muted">{t("certificateNote")}</p>
      </section>
    </PublicShell>
  );
}
