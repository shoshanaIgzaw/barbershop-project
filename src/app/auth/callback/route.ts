import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safePath } from "@/lib/rules";
import { userClient } from "@/lib/supabase";

/** Landing point for links in account emails (confirm address, reset password). */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safePath(params.get("next"));
  const code = params.get("code");
  if (code) {
    const supabase = await userClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(env.siteUrl() + next);
  }
  // Expired link, or opened in another browser than the one that asked for it.
  const prefix = next.startsWith("/en/") ? "/en" : "";
  return NextResponse.redirect(`${env.siteUrl()}${prefix}/login?notice=${next.endsWith("/reset-password") ? "reset_link" : "confirm_link"}`);
}
