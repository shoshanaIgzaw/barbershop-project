"use client";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/routing";
import { login, register, requestReset, resendConsent, resetPassword } from "@/lib/actions/account";
import { enrollSecondFactor, verifySecondFactor } from "@/lib/actions/second-factor";
import { isMinor } from "@/lib/rules";
import { FormError, Submit, useForm } from "./form";
import { Field, Notice, PageTitle, buttonClass, inputClass } from "./ui";

const stack = "flex flex-col gap-4";
const linkClass = "text-gold underline underline-offset-4";

export function LoginForm() {
  const t = useTranslations("login");
  const { state, pending, onSubmit } = useForm(login, undefined);
  return (
    <form onSubmit={onSubmit} className={stack}>
      <FormError code={state?.error} />
      <Field label={t("email")}>
        <input name="email" type="email" required autoComplete="username" dir="ltr" className={inputClass} />
      </Field>
      <Field label={t("password")}>
        <input name="password" type="password" required autoComplete="current-password" dir="ltr" className={inputClass} />
      </Field>
      <Submit pending={pending}>{t("submit")}</Submit>
      <Link href="/forgot-password" className={`${linkClass} self-start py-2 text-sm`}>
        {t("forgot")}
      </Link>
    </form>
  );
}

export function RequestResetForm() {
  const t = useTranslations("reset");
  const l = useTranslations("login");
  const { state, pending, onSubmit } = useForm(requestReset, undefined);
  if (state?.ok) return <Notice tone="ok">{t("requestDone")}</Notice>;
  return (
    <form onSubmit={onSubmit} className={stack}>
      <p className="text-sm text-muted">{t("requestLead")}</p>
      <FormError code={state?.error} />
      <Field label={l("email")}>
        <input name="email" type="email" required autoComplete="username" dir="ltr" className={inputClass} />
      </Field>
      <Submit pending={pending}>{t("requestSubmit")}</Submit>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations("reset");
  const s = useTranslations("signup");
  const { state, pending, onSubmit } = useForm(resetPassword, undefined);
  if (state?.ok) {
    return (
      <div className={stack}>
        <Notice tone="ok">{t("done")}</Notice>
        <Link href="/go" className={buttonClass()}>
          {t("continue")}
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className={stack}>
      <FormError code={state?.error} />
      <Field label={t("password")} hint={s("passwordHint")}>
        <input name="password" type="password" required minLength={10} autoComplete="new-password" dir="ltr" className={inputClass} />
      </Field>
      <Field label={t("confirm")}>
        <input name="confirm" type="password" required autoComplete="new-password" dir="ltr" className={inputClass} />
      </Field>
      <Submit pending={pending}>{t("submit")}</Submit>
    </form>
  );
}

/** problem: why this link cannot be used. A finished sign-up wins over it, since it uses up a single-use link. */
export function RegisterForm({ token, student, title, problem }: { token: string; student: boolean; title: string; problem?: string }) {
  const t = useTranslations("signup");
  const { state, pending, onSubmit } = useForm(register, undefined);
  const [birth, setBirth] = useState("");
  const minor = student && /^\d{4}-/.test(birth) && isMinor(birth);

  if (state?.ok) {
    return (
      <div className={stack}>
        <h1 className="text-2xl font-semibold text-balance">{t("doneTitle")}</h1>
        <p>{t("doneBody", { email: state.email ?? "" })}</p>
        {state.minor ? <Notice tone="wait">{t("doneMinor")}</Notice> : null}
        <p className="text-sm text-muted">{t("doneExisting")}</p>
      </div>
    );
  }
  if (problem) {
    return (
      <>
        <PageTitle title={t("invalidTitle")} />
        <FormError code={problem} />
      </>
    );
  }
  return (
    <form onSubmit={onSubmit} className={stack}>
      <PageTitle title={title} />
      <input type="hidden" name="token" value={token} />
      <Field label={t("fullName")}>
        <input name="full_name" required minLength={2} maxLength={120} autoComplete="name" className={inputClass} />
      </Field>
      <Field label={t("email")}>
        <input name="email" type="email" required autoComplete="email" dir="ltr" className={inputClass} />
      </Field>
      <Field label={t("password")} hint={t("passwordHint")}>
        <input name="password" type="password" required minLength={10} maxLength={72} autoComplete="new-password" dir="ltr" className={inputClass} />
      </Field>
      {student ? (
        <Field label={t("birthDate")}>
          <input name="birth_date" type="date" required min="1906-01-01" value={birth} onChange={(e) => setBirth(e.target.value)} autoComplete="bday" className={inputClass} />
        </Field>
      ) : null}
      {minor ? (
        <Field label={t("parentEmail")} hint={t("parentHint")}>
          <input name="parent_email" type="email" required dir="ltr" className={inputClass} />
        </Field>
      ) : null}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input name="terms" type="checkbox" required className="size-5 flex-none accent-gold" />
        <span>
          {t.rich("terms", {
            link: (chunks: ReactNode) => (
              <Link href="/terms" target="_blank" className={linkClass}>
                {chunks}
              </Link>
            ),
          })}
        </span>
      </label>
      <FormError code={state?.error} />
      <Submit pending={pending}>{t("submit")}</Submit>
    </form>
  );
}

export function ResendConsentForm() {
  const t = useTranslations("pending");
  const { state, pending, onSubmit } = useForm(resendConsent, undefined);
  return (
    <form onSubmit={onSubmit} className={stack}>
      <FormError code={state?.error} />
      {state?.ok ? <Notice tone="ok">{t("resent")}</Notice> : <Submit pending={pending}>{t("resend")}</Submit>}
    </form>
  );
}

function CodeForm({ factorId, next, children }: { factorId: string; next?: string; children: ReactNode }) {
  const t = useTranslations("mfa");
  const { state, pending, onSubmit } = useForm(verifySecondFactor, undefined);
  return (
    <form onSubmit={onSubmit} className={stack}>
      {children}
      <input type="hidden" name="factor" value={factorId} />
      <input type="hidden" name="next" value={next ?? ""} />
      <FormError code={state?.error} />
      <Field label={t("code")}>
        <input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" dir="ltr" className={`${inputClass} text-center text-lg tracking-widest`} />
      </Field>
      <Submit pending={pending}>{t("submit")}</Submit>
    </form>
  );
}

export function SecondFactorForm({ factorId, next }: { factorId?: string; next?: "reset-password" }) {
  const t = useTranslations("mfa");
  const { state, pending, onSubmit } = useForm(enrollSecondFactor, undefined);
  if (factorId) {
    return (
      <CodeForm factorId={factorId} next={next}>
        <p className="text-sm text-muted">{t("verifyLead")}</p>
      </CodeForm>
    );
  }
  if (state?.setup) {
    return (
      <CodeForm factorId={state.setup.id}>
        <p>{t("scan")}</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG from the sign-in service */}
        <img src={state.setup.qr} alt={t("qrAlt")} width={200} height={200} className="self-center rounded bg-white p-2" />
        <p className="text-sm text-muted">
          {t("manual")}
          <code dir="ltr" className="mt-1 block break-all text-ink">
            {state.setup.secret}
          </code>
        </p>
      </CodeForm>
    );
  }
  return (
    <form onSubmit={onSubmit} className={stack}>
      <p>{t("setupLead")}</p>
      <FormError code={state?.error} />
      <Submit pending={pending}>{t("setupStart")}</Submit>
    </form>
  );
}
