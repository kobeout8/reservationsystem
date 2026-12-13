import type { Metadata } from "next";
import { Cormorant_Garamond, Lato } from "next/font/google";
import { getSiteSettings } from "@/lib/settings";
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

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const title = `${settings.restaurant_name} — ${settings.booking_title}`;
  return {
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL || "https://reservationsystem.vercel.app"
    ),
    title,
    description: settings.welcome_subtitle,
    openGraph: {
      siteName: settings.restaurant_name,
      title,
      description: settings.welcome_subtitle,
      images: settings.hero_image_url ? [{ url: settings.hero_image_url }] : [],
    },
  };
}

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
