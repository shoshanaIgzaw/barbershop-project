import { getTranslations } from "next-intl/server";
import { AreaShell } from "@/components/shell";
import { UserActions } from "@/components/staff-forms";
import { PageTitle, Tag, statusTone } from "@/components/ui";
import { requireRole, type Profile } from "@/lib/auth";

export default async function AdminPage() {
  const { supabase, profile } = await requireRole("admin");
  const t = await getTranslations("users");
  const r = await getTranslations("roles");
  const s = await getTranslations("status");
  const { data, error } = await supabase.rpc("admin_list_users");
  if (error) throw new Error(error.message);
  const users = data as Omit<Profile, "email">[];
  return (
    <AreaShell role="admin">
      <PageTitle title={t("title")} lead={t("lead")} />
      <ul className="divide-y divide-line">
        {users.map((u) => (
          <li key={u.id} className="flex flex-col gap-3 py-4 md:flex-row md:items-start md:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-2 md:min-h-11">
              <span className="font-medium">{u.full_name}</span>
              <Tag>{r(u.role)}</Tag>
              <Tag tone={statusTone[u.status]}>{s(u.status)}</Tag>
            </div>
            {u.id === profile.id ? null : <UserActions id={u.id} status={u.status} />}
          </li>
        ))}
      </ul>
    </AreaShell>
  );
}
