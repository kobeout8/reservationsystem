-- ============================================================================
-- Maison Celadon — Idempotent Migration for Dynamic Settings, Whitelist Dates,
-- Dynamic Tables, Dynamic Time Slots, and Atomic Best-Fit FCFS RPC
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Site Settings
CREATE TABLE IF NOT EXISTS public.site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  restaurant_name TEXT NOT NULL DEFAULT 'Maison Celadon',
  eyebrow_tagline TEXT NOT NULL DEFAULT 'Provençal Bistro & Garden Dining',
  booking_title TEXT NOT NULL DEFAULT 'Reserve Your Table',
  welcome_subtitle TEXT NOT NULL DEFAULT 'Join us for sunlit afternoon tea, seasonal Provençal fare, and intimate candlelit evenings.',
  section_1_title TEXT NOT NULL DEFAULT 'Select Your Date',
  section_2_title TEXT NOT NULL DEFAULT 'Party Size',
  section_3_title TEXT NOT NULL DEFAULT 'Preferred Seating',
  section_4_title TEXT NOT NULL DEFAULT 'Guest Details',
  submit_button_label TEXT NOT NULL DEFAULT 'Confirm Reservation',
  large_party_notice TEXT NOT NULL DEFAULT 'For parties larger than our online table capacity, please call us directly for private salon arrangements.',
  footer_note TEXT NOT NULL DEFAULT 'Maison Celadon · 14 Rue des Oliviers · Open by Reservation',
  hero_image_url TEXT NOT NULL DEFAULT '/images/french-countryside-hero.jpg',
  hero_frame_style TEXT NOT NULL DEFAULT 'arch' CHECK (hero_frame_style IN ('arch', 'editorial', 'oval')),
  hero_focal_y INTEGER NOT NULL DEFAULT 50 CHECK (hero_focal_y >= 0 AND hero_focal_y <= 100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 2. Open Dates (Whitelist)
CREATE TABLE IF NOT EXISTS public.open_dates (
  date DATE PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Restaurant Tables
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0 AND capacity <= 50),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Time Slots
CREATE TABLE IF NOT EXISTS public.time_slots (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL,
  start_time TIME NOT NULL,
  period TEXT NOT NULL DEFAULT 'Dinner',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4b. Reminder email tracking column on reservations
ALTER TABLE IF EXISTS public.reservations
  ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;

-- 5. Update atomic RPC
CREATE OR REPLACE FUNCTION public.create_reservation(
  p_date DATE,
  p_time_slot_id INTEGER,
  p_party_size INTEGER,
  p_guest_name TEXT,
  p_guest_email TEXT,
  p_guest_phone TEXT,
  p_special_requests TEXT DEFAULT NULL
)
RETURNS TABLE (
  reservation_id UUID,
  confirmation_code TEXT,
  reservation_date DATE,
  time_slot_id INTEGER,
  time_slot_label TEXT,
  table_id INTEGER,
  table_name TEXT,
  party_size INTEGER,
  guest_name TEXT,
  guest_email TEXT,
  guest_phone TEXT,
  special_requests TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_table_id INTEGER;
  v_table_name TEXT;
  v_slot_label TEXT;
  v_code TEXT;
  v_res_id UUID;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_date::TEXT || ':' || p_time_slot_id::TEXT));

  IF p_date < (NOW() AT TIME ZONE 'Asia/Kuala_Lumpur')::DATE THEN
    RAISE EXCEPTION 'Cannot book a past date.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.open_dates WHERE date = p_date) THEN
    RAISE EXCEPTION 'This date is not open for reservations.' USING ERRCODE = 'P0001';
  END IF;

  SELECT ts.label INTO v_slot_label
  FROM public.time_slots ts
  WHERE ts.id = p_time_slot_id AND ts.is_active = TRUE;

  IF v_slot_label IS NULL THEN
    RAISE EXCEPTION 'Selected seating time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  SELECT rt.id, rt.name
  INTO v_table_id, v_table_name
  FROM public.restaurant_tables rt
  WHERE rt.is_active = TRUE
    AND rt.capacity >= p_party_size
    AND NOT EXISTS (
      SELECT 1
      FROM public.reservations r
      WHERE r.reservation_date = p_date
        AND r.time_slot_id = p_time_slot_id
        AND r.table_id = rt.id
        AND r.status = 'confirmed'
    )
  ORDER BY rt.capacity ASC, rt.sort_order ASC, rt.id ASC
  LIMIT 1;

  IF v_table_id IS NULL THEN
    RAISE EXCEPTION 'No tables are available for % guests at %.', p_party_size, v_slot_label USING ERRCODE = 'P0001';
  END IF;

  v_code := 'MC-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 6));

  INSERT INTO public.reservations (
    confirmation_code,
    reservation_date,
    time_slot_id,
    table_id,
    party_size,
    guest_name,
    guest_email,
    guest_phone,
    special_requests,
    status
  )
  VALUES (
    v_code,
    p_date,
    p_time_slot_id,
    v_table_id,
    p_party_size,
    TRIM(p_guest_name),
    LOWER(TRIM(p_guest_email)),
    TRIM(p_guest_phone),
    NULLIF(TRIM(COALESCE(p_special_requests, '')), ''),
    'confirmed'
  )
  RETURNING id INTO v_res_id;

  RETURN QUERY
  SELECT
    v_res_id,
    v_code,
    p_date,
    p_time_slot_id,
    v_slot_label,
    v_table_id,
    v_table_name,
    p_party_size,
    TRIM(p_guest_name),
    LOWER(TRIM(p_guest_email)),
    TRIM(p_guest_phone),
    NULLIF(TRIM(COALESCE(p_special_requests, '')), '');
END;
$$;

-- 6. Storage Bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-assets', 'restaurant-assets', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read restaurant-assets'
  ) THEN
    CREATE POLICY "Public read restaurant-assets"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'restaurant-assets');
  END IF;
END $$;
