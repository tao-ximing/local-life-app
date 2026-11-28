import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Noto_Serif_SC } from "next/font/google";

import { LanguageProvider } from "@/components/providers/language-provider";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";

import "./globals.css";

// Headings. CJK fonts are served as unicode-range slices; only the glyphs a
// page uses are downloaded, so nothing is preloaded.
const notoSerif = Noto_Serif_SC({
  variable: "--font-noto-serif",
  weight: ["500", "700"],
  preload: false,
});

// Large numerals (dates, temperatures, calories).
const instrument = Instrument_Serif({
  variable: "--font-instrument",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sprout Life",
  description: "A private, local-only journal for diary, cycle, diet, fitness and files.",
  // Home-screen web app (see app/manifest.ts).
  appleWebApp: { capable: true, title: "Sprout", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png", icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f0e8" },
    { media: "(prefers-color-scheme: dark)", color: "#151311" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getLanguage();
  const messages = getMessages(lang);

  return (
    <html lang={lang} suppressHydrationWarning>
      <body className={`${notoSerif.variable} ${instrument.variable}`}>
        <LanguageProvider lang={lang} messages={messages}>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
