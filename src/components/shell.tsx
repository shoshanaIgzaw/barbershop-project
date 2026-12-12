import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/routing";
import { logout } from "@/lib/actions/account";
import { requireRole, type Role } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { LanguageLink, NavLinks } from "./nav";
import { Button, Notice } from "./ui";

function Brand() {
  return (
    <Link href="/" className="flex min-h-11 items-center text-base font-bold" dir="ltr">
      Barber&nbsp;<span className="text-gold">Academy</span>
    </Link>
  );
}

export async function LogoutButtons() {
  const t = await getTranslations("common");
  return (
    <form action={logout} className="flex flex-wrap gap-1">
      <Button type="submit" variant="quiet" name="scope" value="local">
        {t("logout")}
      </Button>
      <Button type="submit" variant="quiet" name="scope" value="global">
        {t("logoutAll")}
      </Button>
    </form>
  );
}

/** Public pages. Narrow: a single form. */
export async function PublicShell({ narrow = false, children }: { narrow?: boolean; children: ReactNode }) {
  const t = await getTranslations("common");
  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-4 sm:px-8">
      <header className="flex items-center justify-between py-3">
        <Brand />
        <div className="flex items-center gap-1">
          <LanguageLink />
          {narrow ? null : (
            <Link href="/login" className="flex min-h-11 items-center rounded border border-line-strong px-4 text-sm hover:bg-raised">
              {t("login")}
            </Link>
          )}
        </div>
      </header>
      <main className={narrow ? "mx-auto w-full max-w-md flex-1 py-8" : "flex-1 py-8 sm:py-16"}>
        {isConfigured() || !narrow ? children : <Notice tone="wait">{t("notConfigured")}</Notice>}
      </main>
    </div>
  );
}

const areas: Record<Role, { href: string; label: string }[]> = {
  student: [{ href: "/student", label: "student" }],
  barber: [
    { href: "/barber", label: "barber" },
    { href: "/barber/invites", label: "barberInvites" },
  ],
  admin: [
    { href: "/admin", label: "admin" },
    { href: "/admin/invites", label: "adminInvites" },
    { href: "/admin/audit", label: "audit" },
  ],
  support: [{ href: "/support", label: "support" }],
};

/** Signed-in pages: side menu on a computer, scrolling tabs on a phone. */
export async function AreaShell({ role, children }: { role: Role; children: ReactNode }) {
  const { profile } = await requireRole(role);
  const nav = await getTranslations("nav");
  const roles = await getTranslations("roles");
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="border-line bg-panel lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-e">
        <div className="flex items-center justify-between px-4 pt-3 lg:px-5">
          <Brand />
          <LanguageLink />
        </div>
        <p className="hidden px-5 pb-4 text-sm text-muted lg:block">
          {profile.full_name}, {roles(role)}
        </p>
        <div className="border-b border-line px-2 pb-2 lg:flex-1 lg:border-0">
          <NavLinks items={areas[role].map((i) => ({ href: i.href, label: nav(i.label) }))} />
        </div>
        <div className="hidden p-2 lg:block">
          <LogoutButtons />
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-10">{children}</main>
        <footer className="border-t border-line p-2 lg:hidden">
          <LogoutButtons />
        </footer>
      </div>
    </div>
  );
}
