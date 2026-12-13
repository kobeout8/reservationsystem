import { cache } from "react";
import { getSupabaseAdmin, isSupabaseConfigured } from "./supabase";
import type { SiteSettings } from "./types";

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 1,
  restaurant_name: "Maison Celadon",
  eyebrow_tagline: "Provençal Bistro & Garden Dining",
  booking_title: "Reserve Your Table",
  welcome_subtitle:
    "Join us for sunlit afternoon tea, seasonal Provençal fare, and intimate candlelit evenings.",
  section_1_title: "Select Your Date",
  section_2_title: "Party Size",
  section_3_title: "Preferred Seating",
  section_4_title: "Guest Details",
  submit_button_label: "Confirm Reservation",
  large_party_notice:
    "For parties larger than our online table capacity, please call us directly for private salon arrangements.",
  footer_note: "Maison Celadon · 14 Rue des Oliviers · Open by Reservation",
  hero_image_url: "/images/french-countryside-hero.jpg",
  hero_frame_style: "arch",
  hero_focal_y: 50,
};

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  if (!isSupabaseConfigured()) {
    return DEFAULT_SITE_SETTINGS;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("site_settings")
      .select("*")
      .eq("id", 1)
      .single();

    if (error || !data) {
      return DEFAULT_SITE_SETTINGS;
    }

    return {
      ...DEFAULT_SITE_SETTINGS,
      ...data,
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
});
