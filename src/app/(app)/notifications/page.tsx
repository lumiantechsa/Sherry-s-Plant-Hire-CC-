import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NotificationList } from "./notification-list";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, type, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(100);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifications" subtitle="Only what needs your attention." />
      <Card>{data?.length ? <NotificationList items={data} /> : <EmptyState icon={Bell} title="No notifications" />}</Card>
    </div>
  );
}
