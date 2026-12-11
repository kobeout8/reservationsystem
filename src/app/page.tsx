import { getSiteSettings } from "@/lib/settings";
import { BookingExperience } from "@/components/BookingExperience";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const [settings, params] = await Promise.all([getSiteSettings(), searchParams]);
  return <BookingExperience settings={settings} initialDate={params.date} />;
}
