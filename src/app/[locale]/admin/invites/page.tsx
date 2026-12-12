import { InvitesPage } from "@/components/invites-page";
import { AreaShell } from "@/components/shell";

export default function AdminInvitesPage() {
  return (
    <AreaShell role="admin">
      <InvitesPage role="admin" />
    </AreaShell>
  );
}
