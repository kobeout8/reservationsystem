export type HeroFrameStyle = "arch" | "editorial" | "oval";

export interface SiteSettings {
  id: number;
  restaurant_name: string;
  eyebrow_tagline: string;
  booking_title: string;
  welcome_subtitle: string;
  section_1_title: string;
  section_2_title: string;
  section_3_title: string;
  section_4_title: string;
  submit_button_label: string;
  large_party_notice: string;
  footer_note: string;
  hero_image_url: string;
  hero_frame_style: HeroFrameStyle;
  hero_focal_y: number;
  updated_at?: string;
}

export interface RestaurantTable {
  id: number;
  name: string;
  capacity: number;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
}

export interface TimeSlot {
  id: number;
  label: string;
  start_time: string;
  period: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
}

export interface Reservation {
  id: string;
  confirmation_code: string;
  reservation_date: string;
  time_slot_id: number;
  table_id: number;
  party_size: number;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  special_requests: string | null;
  status: "confirmed" | "cancelled";
  created_at: string;
  time_slots?: { label: string; period: string } | null;
  restaurant_tables?: { name: string; capacity: number } | null;
}

export interface AvailabilitySlot {
  id: number;
  label: string;
  start_time: string;
  period: string;
  available: boolean;
  remaining_tables: number;
}
