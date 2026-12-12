import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { inviteState } from "@/lib/rules";
import { InviteButtons, InviteForm } from "./staff-forms";
import { PageTitle, Panel, Tag } from "./ui";

interface Invite {
  id: string;
  token: string;
  role: string;
  label: string | null;
  max_uses: number | null;
  use_count: number;
  expires_at: string | null;
  revoked_at: string | null;
}

export async function InvitesPage({ role }: { role: "barber" | "admin" }) {
  const { supabase } = await requireRole(role);
  const t = await getTranslations("invites");
  const r = await getTranslations("roles");
  const format = await getFormatter();
  const prefix = (await getLocale()) === "he" ? "" : "/en";
  const { data, error } = await supabase
    .from("invites")
    .select("id, token, role, label, max_uses, use_count, expires_at, revoked_at")
    .order("created_at", { ascending: false })
    .returns<Invite[]>();
  if (error) throw new Error(error.message);

  return (
    <>
      <PageTitle title={t(role === "admin" ? "titleAdmin" : "titleBarber")} />
      <Panel className="mb-6">
        <InviteForm roles={role === "admin" ? ["barber", "support"] : ["student"]} />
      </Panel>
      {data.length === 0 ? <p className="text-muted">{t("empty")}</p> : null}
      <ul className="divide-y divide-line">
        {data.map((i) => {
          const state = inviteState({ ...i, revoked: !!i.revoked_at });
          const link = `${env.siteUrl()}${prefix}/invite/${i.token}`;
          return (
            <li key={i.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{i.label ?? t("noLabel")}</span>
                  <Tag tone={state === "valid" ? "ok" : "plain"}>{t(state === "used" ? "usedUp" : state)}</Tag>
                  {role === "admin" ? <Tag>{r(i.role)}</Tag> : null}
                </div>
                <span className="text-sm text-muted">
                  {t("used", { count: i.use_count, max: i.max_uses === null ? "none" : String(i.max_uses) })}
                  {" · "}
                  {i.expires_at ? t("expires", { date: format.dateTime(new Date(i.expires_at), { dateStyle: "medium" }) }) : t("noExpiry")}
                </span>
              </div>
              {state === "valid" ? <InviteButtons id={i.id} link={link} /> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
