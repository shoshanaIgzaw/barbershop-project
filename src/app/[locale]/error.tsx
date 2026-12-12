"use client";
import { useTranslations } from "next-intl";
import { Button, PageTitle } from "@/components/ui";

export default function ErrorPage() {
  const t = useTranslations("common");
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <PageTitle title={t("failed")} />
      <Button onClick={() => window.location.reload()}>{t("retry")}</Button>
    </main>
  );
}
