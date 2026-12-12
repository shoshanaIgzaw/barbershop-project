"use client";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { buttonClass } from "./ui";

export function LanguageLink() {
  const t = useTranslations("common");
  const other = useLocale() === "he" ? "en" : "he";
  return (
    <Link href={usePathname()} locale={other} lang={other} className={buttonClass("quiet")}>
      {t("otherLanguage")}
    </Link>
  );
}

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={path === i.href ? "page" : undefined}
          className="flex min-h-11 items-center whitespace-nowrap rounded px-3 text-sm text-muted hover:bg-raised hover:text-ink aria-[current=page]:bg-raised aria-[current=page]:font-semibold aria-[current=page]:text-gold"
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
