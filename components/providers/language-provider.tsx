"use client";

import { createContext, useContext } from "react";

import type { Language, Messages } from "@/lib/i18n";

const LanguageContext = createContext<{ lang: Language; messages: Messages } | null>(null);

export function LanguageProvider({
  lang,
  messages,
  children,
}: {
  lang: Language;
  messages: Messages;
  children: React.ReactNode;
}) {
  return (
    <LanguageContext.Provider value={{ lang, messages }}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useLanguage must be used within LanguageProvider.");
  }

  return context;
}
