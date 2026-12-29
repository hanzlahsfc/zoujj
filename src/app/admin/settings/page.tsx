import { requireAdmin } from "@/lib/admin";
import { AdminIdentityForm } from "../forms";

export const instant = false;
export const metadata = { title: "Admin Settings - Zoujj" };

type Identity = {
  user_id: string;
  display_name: string;
  staff_code: string;
  mobile: string | null;
};

export default async function AdminSettingsPage() {
  const { supabase, user } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_ensure_identity");
  if (error) throw new Error(`Failed to load admin identity: ${error.message}`);
  const identity = (Array.isArray(data) ? data[0] : data) as Identity | null;

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Admin settings / ایڈمن سیٹنگز</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Your staff name, mobile, and unique staff ID (shown on managed profiles you create).
        </p>
        <p className="text-xs text-neutral-400 mt-1">Signed in as {user.email}</p>
      </div>
      <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
        <AdminIdentityForm
          defaults={{
            display_name: identity?.display_name ?? "",
            staff_code: identity?.staff_code ?? "",
            mobile: identity?.mobile ?? "",
          }}
        />
      </section>
    </div>
  );
}
