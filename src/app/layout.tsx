import type { Metadata } from "next";
import { Cormorant_Garamond, Lato } from "next/font/google";
import { DEFAULT_SITE_SETTINGS } from "@/lib/settings";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
});

const lato = Lato({
  subsets: ["latin"],
  weight: ["300", "400", "700"],
  variable: "--font-lato",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://reservationsystem.vercel.app"
  ),
  title: `${DEFAULT_SITE_SETTINGS.restaurant_name} — ${DEFAULT_SITE_SETTINGS.booking_title}`,
  description: DEFAULT_SITE_SETTINGS.welcome_subtitle,
  openGraph: {
    title: `${DEFAULT_SITE_SETTINGS.restaurant_name} — ${DEFAULT_SITE_SETTINGS.booking_title}`,
    description: DEFAULT_SITE_SETTINGS.welcome_subtitle,
    images: DEFAULT_SITE_SETTINGS.hero_image_url
      ? [{ url: DEFAULT_SITE_SETTINGS.hero_image_url }]
      : [],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${cormorant.variable} ${lato.variable}`}>
      <body className="antialiased selection:bg-[#556B57]/20 selection:text-[#2E2620]">
        {children}
      </body>
    </html>
  );
}
