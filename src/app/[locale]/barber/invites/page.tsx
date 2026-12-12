import { InvitesPage } from "@/components/invites-page";
import { AreaShell } from "@/components/shell";

export default function BarberInvitesPage() {
  return (
    <AreaShell role="barber">
      <InvitesPage role="barber" />
    </AreaShell>
  );
}
