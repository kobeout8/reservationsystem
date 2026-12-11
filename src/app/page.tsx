import { getSiteSettings } from "@/lib/settings";
import { BookingExperience } from "@/components/BookingExperience";

export const instant = false;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const [settings, params] = await Promise.all([getSiteSettings(), searchParams]);
  return <BookingExperience settings={settings} initialDate={params.date} />;
}
