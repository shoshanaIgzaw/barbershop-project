import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/routing";
import { homePath } from "@/lib/auth";

/** After signing in: sends each person to the right place. */
export default async function GoPage() {
  redirect({ href: await homePath(), locale: await getLocale() });
}
