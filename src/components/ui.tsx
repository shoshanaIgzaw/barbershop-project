import type { ComponentProps, ReactNode } from "react";
import type { AccountStatus } from "@/lib/auth";

const variants = {
  primary: "bg-gold font-semibold text-on-gold hover:bg-gold-hover",
  secondary: "border border-line-strong hover:bg-raised",
  danger: "border border-bad/60 text-bad hover:bg-bad/10",
  quiet: "text-muted hover:bg-raised hover:text-ink",
};
export type Variant = keyof typeof variants;

export const buttonClass = (variant: Variant = "primary", extra = "") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${extra}`;

export function Button({ variant, className, type = "button", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function Panel({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-lg border border-line bg-panel p-5 sm:p-6 ${className}`} {...props} />;
}

export const inputClass =
  "min-h-11 w-full rounded border border-line-strong bg-field px-3 py-2 text-base text-ink placeholder:text-muted sm:text-sm";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

const tones = {
  ok: "border-ok/40 bg-ok/10 text-ok",
  wait: "border-wait/40 bg-wait/10 text-wait",
  bad: "border-bad/40 bg-bad/10 text-bad",
  plain: "border-line bg-raised text-muted",
};
export type Tone = keyof typeof tones;

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`rounded border px-3 py-2.5 text-sm ${tones[tone]}`}>
      {children}
    </div>
  );
}

export function Tag({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export const statusTone: Record<AccountStatus, Tone> = {
  active: "ok",
  pending_parent: "wait",
  consent_revoked: "bad",
  suspended: "bad",
  removed: "plain",
};

export function PageTitle({ title, lead, action }: { title: string; lead?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold text-balance sm:text-3xl">{title}</h1>
        {lead ? <p className="max-w-prose text-sm text-muted">{lead}</p> : null}
      </div>
      {action}
    </div>
  );
}
