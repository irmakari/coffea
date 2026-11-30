import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';

// The languages the app is written in, each under its own name.
export const languages = {
  en: { name: 'English', locale: 'en-US' },
  tr: { name: 'Türkçe', locale: 'tr-TR' },
} as const;

export type Language = keyof typeof languages;
export const languageNames = Object.keys(languages) as Language[];

// Like the theme, the language is a choice for this phone, kept on the
// device and read before any screen draws.
const KEY = 'coffea.language';

// Until one is picked, the app follows the phone where it can.
function deviceLanguage(): Language {
  try {
    const device = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    return device.startsWith('tr') ? 'tr' : 'en';
  } catch {
    return 'en';
  }
}

function savedLanguage(): Language {
  const saved = localStorage.getItem(KEY);
  return saved && saved in languages ? (saved as Language) : deviceLanguage();
}

let current: Language = savedLanguage();
const listeners = new Set<() => void>();

export function currentLanguage(): Language {
  return current;
}

// "en-US" or "tr-TR": what dates, numbers and prices are formatted with.
export function currentLocale(): string {
  return languages[current].locale;
}

export function setLanguage(language: Language) {
  if (language === current) return;
  current = language;
  localStorage.setItem(KEY, language);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, currentLanguage);
}
