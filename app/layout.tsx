import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";

import { LanguageProvider } from "@/components/providers/language-provider";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";

import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Sprout Life",
  description: "A local-only lifestyle tracker for diary, cycle, garden, diet, and files.",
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
      <body className={`${dmSans.variable} ${cormorant.variable} bg-[var(--app-bg)] antialiased`}>
        <LanguageProvider lang={lang} messages={messages}>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
