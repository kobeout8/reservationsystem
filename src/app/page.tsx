import { getSiteSettings } from "@/lib/settings";
import { BookingExperience } from "@/components/BookingExperience";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; partySize?: string }>;
}) {
  const [settings, params] = await Promise.all([getSiteSettings(), searchParams]);

  const rawParty = params.partySize ? Number(params.partySize) : NaN;
  const initialPartySize =
    Number.isInteger(rawParty) && rawParty >= 1 && rawParty <= 50
      ? rawParty
      : undefined;

  return (
    <BookingExperience
      settings={settings}
      initialDate={params.date}
      initialPartySize={initialPartySize}
    />
  );
}
