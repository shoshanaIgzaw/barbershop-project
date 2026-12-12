import { getTranslations } from "next-intl/server";
import { AreaShell } from "@/components/shell";
import { PageTitle, Tag, buttonClass, statusTone } from "@/components/ui";
import { Link } from "@/i18n/routing";
import { requireRole, type Profile } from "@/lib/auth";

export default async function BarberPage() {
  const { supabase } = await requireRole("barber");
  const t = await getTranslations("barber");
  const s = await getTranslations("status");
  const { data: students, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, status")
    .eq("role", "student")
    .order("full_name")
    .returns<Profile[]>();
  if (error) throw new Error(error.message);
  return (
    <AreaShell role="barber">
      <PageTitle
        title={t("title")}
        action={
          <Link href="/barber/invites" className={buttonClass()}>
            {t("invite")}
          </Link>
        }
      />
      {students.length === 0 ? <p className="text-muted">{t("empty")}</p> : null}
      <ul className="divide-y divide-line">
        {students.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-4 py-4">
            <span className="min-w-0 truncate font-medium">{p.full_name}</span>
            <Tag tone={statusTone[p.status]}>{s(p.status)}</Tag>
          </li>
        ))}
      </ul>
    </AreaShell>
  );
}
