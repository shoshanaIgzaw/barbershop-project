"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { createInvite, manageUser, revokeInvite } from "@/lib/actions/staff";
import type { AccountStatus } from "@/lib/auth";
import { FormError, Submit, useForm } from "./form";
import { Button, Field, Notice, inputClass } from "./ui";

export function InviteForm({ roles }: { roles: ("student" | "barber" | "support")[] }) {
  const t = useTranslations("invites");
  const r = useTranslations("roles");
  const { state, pending, onSubmit } = useForm(createInvite, undefined);
  const [kind, setKind] = useState("single");
  return (
    <form onSubmit={onSubmit} className="grid items-end gap-4 sm:grid-cols-2">
      {roles.length > 1 ? (
        <Field label={t("role")}>
          <select name="role" className={inputClass}>
            {roles.map((role) => (
              <option key={role} value={role}>
                {r(role)}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <input type="hidden" name="role" value={roles[0]} />
      )}
      <Field label={t("label")}>
        <input name="label" maxLength={120} placeholder={t("labelExample")} className={inputClass} />
      </Field>
      <Field label={t("kind")}>
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className={inputClass}>
          <option value="single">{t("single")}</option>
          <option value="multi">{t("multi")}</option>
        </select>
      </Field>
      {kind === "multi" ? (
        <Field label={t("maxUses")}>
          <input name="max_uses" type="number" min={1} max={10000} className={inputClass} />
        </Field>
      ) : null}
      <Field label={t("days")}>
        <input name="days" type="number" min={1} max={365} defaultValue={14} className={inputClass} />
      </Field>
      <div className="flex flex-col gap-3 sm:col-span-2 sm:items-start">
        <FormError code={state?.error} />
        <Submit pending={pending}>{t("create")}</Submit>
      </div>
    </form>
  );
}

export function InviteButtons({ id, link }: { id: string; link: string }) {
  const t = useTranslations("invites");
  const { state, pending, onSubmit } = useForm(revokeInvite, undefined);
  const [copied, setCopied] = useState(false);
  return (
    <form onSubmit={onSubmit} className="flex flex-none flex-wrap gap-2">
      <input type="hidden" name="id" value={id} />
      <FormError code={state?.error} />
      <Button
        variant="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
      </Button>
      <Submit pending={pending} variant="danger">
        {t("revoke")}
      </Submit>
    </form>
  );
}

/** Every admin action on a person asks for a reason first; the database logs it. */
export function UserActions({ id, status }: { id: string; status: AccountStatus }) {
  const t = useTranslations("users");
  const c = useTranslations("common");
  const format = useFormatter();
  const { state, pending, onSubmit } = useForm(manageUser, undefined);
  const [chosen, setChosen] = useState<{ what: string; after: typeof state } | null>(null);
  // Close the reason form once its action has succeeded.
  const what = chosen && (chosen.after === state || state?.error) ? chosen.what : null;
  const options = ["view", ...(status === "active" ? ["suspended", "removed"] : status === "removed" ? ["active"] : ["active", "removed"])];
  const day = (value: string | null | undefined) => (value ? format.dateTime(new Date(value), { dateStyle: "medium" }) : t("none"));

  return (
    <div className="flex flex-col gap-3">
      {what ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <input type="hidden" name="user" value={id} />
          <input type="hidden" name="what" value={what} />
          <Field label={t("reason")}>
            <input name="reason" required minLength={3} autoFocus className={inputClass} />
          </Field>
          <FormError code={state?.error} />
          <div className="flex flex-wrap gap-2">
            <Submit pending={pending} variant={what === "removed" || what === "suspended" ? "danger" : "primary"}>
              {t("confirm", { action: t(what) })}
            </Submit>
            <Button variant="quiet" onClick={() => setChosen(null)}>
              {c("cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-1">
          {options.map((o) => (
            <Button key={o} variant="quiet" onClick={() => setChosen({ what: o, after: state })}>
              {t(o)}
            </Button>
          ))}
        </div>
      )}
      {state?.notice ? <Notice tone="wait">{t("parentNotice")}</Notice> : null}
      {state?.details ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">{t("email")}</dt>
          <dd className="break-all">{state.details.email}</dd>
          <dt className="text-muted">{t("birthDate")}</dt>
          <dd>{day(state.details.birth_date)}</dd>
          <dt className="text-muted">{t("parentEmail")}</dt>
          <dd className="break-all">{state.details.parent_email ?? t("none")}</dd>
          <dt className="text-muted">{t("consentSigned")}</dt>
          <dd>{day(state.details.consent_signed_at)}</dd>
        </dl>
      ) : null}
    </div>
  );
}
