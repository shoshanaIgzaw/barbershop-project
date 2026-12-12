import { getFormatter, getTranslations } from "next-intl/server";
import { AreaShell } from "@/components/shell";
import { PageTitle } from "@/components/ui";
import { requireRole, type Profile } from "@/lib/auth";

interface Entry {
  id: number;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  data: { reason?: string; from?: string; to?: string; role?: string };
  created_at: string;
}

export default async function AuditPage() {
  const { supabase } = await requireRole("admin");
  const t = await getTranslations("audit");
  const a = await getTranslations("actions");
  const s = await getTranslations("status");
  const r = await getTranslations("roles");
  const format = await getFormatter();
  const [log, users] = await Promise.all([
    supabase.from("audit_log").select("*").order("id", { ascending: false }).limit(200).returns<Entry[]>(),
    supabase.rpc("admin_list_users"),
  ]);
  if (log.error || users.error) throw new Error((log.error ?? users.error)!.message);
  const names = new Map((users.data as Profile[]).map((u) => [u.id, u.full_name]));
  const label = (action: string) => {
    const key = action.replaceAll(".", "_");
    return a.has(key) ? a(key) : action;
  };
  const details = (e: Entry) =>
    [
      e.entity_type === "profile" && e.entity_id !== e.actor_id ? names.get(e.entity_id ?? "") : null,
      e.data.role ? r(e.data.role) : null,
      e.data.from && e.data.to ? `${s(e.data.from)} > ${s(e.data.to)}` : null,
      e.data.reason,
    ]
      .filter(Boolean)
      .join(", ");

  return (
    <AreaShell role="admin">
      <PageTitle title={t("title")} lead={t("lead")} />
      {log.data.length === 0 ? (
        <p className="text-muted">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("title")}>
          <table className="w-full min-w-[40rem] text-start text-sm">
            <thead className="text-muted">
              <tr>
                {(["when", "who", "what", "details"] as const).map((c) => (
                  <th key={c} scope="col" className="py-2 pe-4 text-start font-medium">
                    {t(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {log.data.map((e) => (
                <tr key={e.id}>
                  <td className="py-3 pe-4 whitespace-nowrap tabular-nums">
                    {format.dateTime(new Date(e.created_at), { dateStyle: "short", timeStyle: "short" })}
                  </td>
                  <td className="py-3 pe-4">{(e.actor_id && names.get(e.actor_id)) ?? t("system")}</td>
                  <td className="py-3 pe-4">{label(e.action)}</td>
                  <td className="py-3">{details(e)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AreaShell>
  );
}
