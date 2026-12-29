import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import CreateManagedMemberForm from "../../create-managed-form";

export const instant = false;
export const metadata = { title: "Create Managed Profile - Admin" };

export default async function NewManagedUserPage() {
  await requireAdmin();
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/admin/users" className="text-sm text-neutral-500 hover:text-[#440D10]">
        ← Members
      </Link>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold">Create Admin-Managed Profile</h1>
          <p className="text-sm text-neutral-500 mt-1">
            For executive and home-visit clients. Choose Free to grant a free member profile, or a paid tier for a verified, locked profile. No email, SMS, or OTP is sent to the client.
            <span className="block mt-0.5" lang="ur">ایگزیکٹو / گھر پر ملاقات والے کلائنٹس کے لیے — بغیر ای میل یا او ٹی پی کے مقفل پروفائل</span>
          </p>
        </div>
        <Link
          href="/admin/users/new/full"
          className="inline-flex min-h-10 items-center rounded-lg border border-[#440D10]/30 px-4 text-sm font-semibold text-[#440D10] hover:bg-[#440D10]/5"
        >
          Create Full Profile →
        </Link>
      </div>
      <CreateManagedMemberForm />
    </div>
  );
}
