import { AppShell } from "@/components/app/app-shell";
import { requireUser, isStaff } from "@/lib/auth";
import { getBranding } from "@/lib/branding";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.rpc("run_daily_housekeeping");

  const staff = isStaff(user.role);
  const [branding, notif, cards, invoices] = await Promise.all([
    getBranding(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    staff
      ? supabase.from("job_cards").select("id", { count: "exact", head: true }).eq("status", "submitted")
      : Promise.resolve({ count: 0 }),
    user.role === "admin"
      ? supabase.from("invoices").select("id", { count: "exact", head: true }).in("status", ["draft", "awaiting_approval"])
      : staff
        ? supabase.from("invoices").select("id", { count: "exact", head: true }).eq("status", "draft")
        : Promise.resolve({ count: 0 }),
  ]);

  return (
    <AppShell
      user={{ name: user.profile.full_name, email: user.email, role: user.role }}
      branding={branding}
      counts={{ notifications: notif.count ?? 0, cards: cards.count ?? 0, invoices: invoices.count ?? 0 }}
    >
      {children}
    </AppShell>
  );
}
