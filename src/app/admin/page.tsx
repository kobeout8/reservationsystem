import { isAdminAuthenticated } from "@/lib/auth";
import { getSiteSettings } from "@/lib/settings";
import { AdminLoginForm } from "@/components/AdminLoginForm";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [authenticated, settings] = await Promise.all([
    isAdminAuthenticated(),
    getSiteSettings(),
  ]);

  if (!authenticated) {
    return <AdminLoginForm restaurantName={settings.restaurant_name} />;
  }

  return <AdminDashboard initialSettings={settings} />;
}
