import "server-only";
import { getTranslations } from "next-intl/server";
import { sendEmail } from "./email";
import { env } from "./env";
import { errorCode } from "./rules";
import { serverClient } from "./supabase";

/** Emails the parent a fresh signing link. Returns an error code, or null when sent. */
export async function sendConsentEmail(studentId: string): Promise<string | null> {
  const { data, error } = await serverClient().rpc("issue_consent_link", { p_student: studentId });
  const row = data?.[0];
  if (error || !row) return errorCode(error?.message);
  const t = await getTranslations({ locale: row.locale, namespace: "consentEmail" });
  const sent = await sendEmail({
    to: row.parent_email,
    subject: t("subject", { name: row.student_name }),
    body: t("body", { name: row.student_name }),
    button: t("button"),
    link: `${env.siteUrl()}/${row.locale}/consent/${row.token}`,
    dir: row.locale === "he" ? "rtl" : "ltr",
  });
  return sent ? null : "email_failed";
}
