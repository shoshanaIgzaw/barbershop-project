import "server-only";

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

interface Email {
  to: string;
  subject: string;
  body: string;
  button: string;
  link: string;
  dir: "rtl" | "ltr";
}

/** Returns false when the email was not sent. Without a provider, development prints it and production refuses. */
export async function sendEmail({ to, subject, body, button, link, dir }: Email): Promise<boolean> {
  const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env;
  if (!key || !from) {
    if (process.env.NODE_ENV === "production") {
      console.error("email not sent: RESEND_API_KEY and EMAIL_FROM are not set");
      return false;
    }
    console.info(`\n[email] to ${to}\n${subject}\n${body}\n${link}\n`);
    return true;
  }
  const html = `<div dir="${dir}" style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6">
<p>${escapeHtml(body)}</p>
<p><a href="${link}" style="display:inline-block;background:#d4af37;color:#0b0f15;padding:12px 20px;border-radius:4px;text-decoration:none;font-weight:bold">${escapeHtml(button)}</a></p>
<p style="color:#666;font-size:13px;word-break:break-all">${link}</p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
    });
    if (!res.ok) console.error("email not sent", res.status);
    return res.ok;
  } catch (e) {
    console.error("email not sent", e);
    return false;
  }
}
