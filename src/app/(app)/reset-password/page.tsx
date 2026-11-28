import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Change password" };

export default async function ResetPasswordPage() {
  await requireUser();
  return (
    <div className="max-w-md">
      <PageHeader title="Change password" subtitle="Choose a strong password of at least 10 characters." />
      <Card>
        <CardBody>
          <PasswordForm />
        </CardBody>
      </Card>
    </div>
  );
}
