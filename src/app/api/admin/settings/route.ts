import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getSiteSettings } from "@/lib/settings";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const settings = await getSiteSettings();
  return NextResponse.json({ settings });
}

export async function PUT(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const updatePayload = {
    id: 1,
    restaurant_name: String(body.restaurant_name || "Maison Celadon").trim(),
    eyebrow_tagline: String(body.eyebrow_tagline || "").trim(),
    booking_title: String(body.booking_title || "").trim(),
    welcome_subtitle: String(body.welcome_subtitle || "").trim(),
    section_1_title: String(body.section_1_title || "").trim(),
    section_2_title: String(body.section_2_title || "").trim(),
    section_3_title: String(body.section_3_title || "").trim(),
    section_4_title: String(body.section_4_title || "").trim(),
    submit_button_label: String(body.submit_button_label || "Confirm Reservation").trim(),
    large_party_notice: String(body.large_party_notice || "").trim(),
    footer_note: String(body.footer_note || "").trim(),
    hero_image_url: String(body.hero_image_url || "/images/french-countryside-hero.jpg").trim(),
    hero_frame_style: ["arch", "editorial", "oval"].includes(body.hero_frame_style)
      ? body.hero_frame_style
      : "arch",
    hero_focal_y: Math.min(100, Math.max(0, Number(body.hero_focal_y ?? 50))),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("site_settings")
    .upsert(updatePayload, { onConflict: "id" })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: data });
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const fileName = `hero-${Date.now()}.${ext}`;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = new Uint8Array(arrayBuffer);

    const supabase = getSupabaseAdmin();
    const { error: uploadError } = await supabase.storage
      .from("restaurant-assets")
      .upload(fileName, buffer, {
        contentType: file.type || "image/jpeg",
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    const { data: publicUrlData } = supabase.storage
      .from("restaurant-assets")
      .getPublicUrl(fileName);

    return NextResponse.json({ url: publicUrlData.publicUrl });
  } catch (err) {
    console.error("[Settings Upload] Error:", err);
    return NextResponse.json({ error: "Failed to upload image." }, { status: 500 });
  }
}
