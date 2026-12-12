import { getTranslations } from "next-intl/server";
import { ConsentFlow } from "@/components/consent-form";
import { PublicShell } from "@/components/shell";
import { Notice } from "@/components/ui";
import { isConfigured } from "@/lib/env";
import { userClient } from "@/lib/supabase";

export default async function ConsentPage({ params }: { params: Promise<{ token: string }> }) {
  if (!isConfigured()) return <PublicShell narrow>{null}</PublicShell>;
  const { token } = await params;
  const e = await getTranslations("errors");
  const { data, error } = await (await userClient()).rpc("get_consent", { p_token: token });
  if (error) throw new Error(error.message);
  const consent = data?.[0];
  return (
    <PublicShell narrow>
      {!consent || consent.expired ? (
        <Notice tone="wait">{e(consent ? "consent_expired" : "consent_not_found")}</Notice>
      ) : (
        <ConsentFlow token={token} name={consent.student_name} signed={consent.signed} revoked={consent.revoked} />
      )}
    </PublicShell>
  );
}
