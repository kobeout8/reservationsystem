-- ============================================================================
-- Maison Celadon — Restaurant Reservation System Schema
-- Complete fresh-install schema for Supabase (PostgreSQL + Storage + RPC)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Site Settings (Singleton Row id = 1)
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

-- 2. Open Dates (Strict Whitelist Mode: closed by default unless listed here)
CREATE TABLE IF NOT EXISTS public.open_dates (
  date DATE PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Restaurant Tables (Dynamic Table Management)
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0 AND capacity <= 50),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Time Slots (Dynamic Dining Periods)
CREATE TABLE IF NOT EXISTS public.time_slots (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL,
  start_time TIME NOT NULL,
  period TEXT NOT NULL DEFAULT 'Dinner',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Reservations
CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  confirmation_code TEXT UNIQUE NOT NULL,
  reservation_date DATE NOT NULL,
  time_slot_id INTEGER NOT NULL REFERENCES public.time_slots(id) ON DELETE RESTRICT,
  table_id INTEGER NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE RESTRICT,
  party_size INTEGER NOT NULL CHECK (party_size > 0),
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT NOT NULL,
  special_requests TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  reminder_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent double-booking a table for the same date and time slot
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservations_unique_active_booking
  ON public.reservations (reservation_date, time_slot_id, table_id)
  WHERE status = 'confirmed';

CREATE INDEX IF NOT EXISTS idx_reservations_date_status
  ON public.reservations (reservation_date, status);

-- 6. Seed Default Tables
INSERT INTO public.restaurant_tables (name, capacity, sort_order, is_active)
SELECT * FROM (VALUES
  ('Bistro Table 1', 2, 10, TRUE),
  ('Bistro Table 2', 2, 20, TRUE),
  ('Window Table 3', 4, 30, TRUE),
  ('Garden Table 4', 4, 40, TRUE),
  ('Olive Grove 5', 6, 50, TRUE),
  ('Provence Salon 6', 8, 60, TRUE)
) AS v(name, capacity, sort_order, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.restaurant_tables);

-- 7. Seed Default Time Slots
INSERT INTO public.time_slots (label, start_time, period, sort_order, is_active)
SELECT * FROM (VALUES
  ('12:00 PM', '12:00:00'::TIME, 'Lunch', 10, TRUE),
  ('1:30 PM', '13:30:00'::TIME, 'Lunch', 20, TRUE),
  ('3:30 PM', '15:30:00'::TIME, 'Afternoon', 30, TRUE),
  ('5:30 PM', '17:30:00'::TIME, 'Dinner', 40, TRUE),
  ('7:00 PM', '19:00:00'::TIME, 'Dinner', 50, TRUE),
  ('8:30 PM', '20:30:00'::TIME, 'Dinner', 60, TRUE)
) AS v(label, start_time, period, sort_order, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.time_slots);

-- 8. Seed Initial Open Dates (next 14 days so new installs are immediately testable)
INSERT INTO public.open_dates (date)
SELECT (CURRENT_DATE + i)::DATE
FROM generate_series(0, 13) AS i
ON CONFLICT (date) DO NOTHING;

-- 9. Atomic Best-Fit FCFS Reservation RPC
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
  -- Serialize concurrent bookings for the same date + time slot
  PERFORM pg_advisory_xact_lock(hashtext(p_date::TEXT || ':' || p_time_slot_id::TEXT));

  -- 1. Enforce strict open_dates whitelist (Malaysia Time, UTC+8)
  IF p_date < (NOW() AT TIME ZONE 'Asia/Kuala_Lumpur')::DATE THEN
    RAISE EXCEPTION 'Cannot book a past date.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.open_dates WHERE date = p_date) THEN
    RAISE EXCEPTION 'This date is not open for reservations.' USING ERRCODE = 'P0001';
  END IF;

  -- 2. Verify active time slot
  SELECT ts.label INTO v_slot_label
  FROM public.time_slots ts
  WHERE ts.id = p_time_slot_id AND ts.is_active = TRUE;

  IF v_slot_label IS NULL THEN
    RAISE EXCEPTION 'Selected seating time is no longer available.' USING ERRCODE = 'P0001';
  END IF;

  -- 3. Best-Fit FCFS: smallest active table with capacity >= party_size not yet booked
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

  -- 4. Generate unique confirmation code
  v_code := 'MC-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 6));

  -- 5. Insert reservation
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

-- 10. Supabase Storage Bucket for Hero / Logo Photos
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
