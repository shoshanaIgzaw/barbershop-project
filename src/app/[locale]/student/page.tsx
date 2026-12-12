import { getTranslations } from "next-intl/server";
import { AreaShell } from "@/components/shell";
import { PageTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export default async function StudentPage() {
  const { supabase, profile } = await requireRole("student");
  const t = await getTranslations("student");
  const { data: barbers, error } = await supabase.from("profiles").select("id, full_name").eq("role", "barber");
  if (error) throw new Error(error.message);
  return (
    <AreaShell role="student">
      <PageTitle title={t("title", { name: profile.full_name })} />
      {barbers.length ? (
        <p className="mb-4">
          {t("myBarber")}: <strong>{barbers.map((b) => b.full_name).join(", ")}</strong>
        </p>
      ) : null}
      <p className="text-muted">{t("empty")}</p>
    </AreaShell>
  );
}
