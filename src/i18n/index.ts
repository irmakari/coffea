import { en } from './en';
import { currentLanguage, type Language } from './language';
import { tr } from './tr';

// One dictionary per language, all in the shape of `en`. Which one is read
// is decided at each call, so a new language shows as soon as screens redraw.
const dictionaries: Record<Language, unknown> = { en, tr };

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type TranslationKey = Leaves<typeof en>;

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  let value: unknown = dictionaries[currentLanguage()];
  for (const part of key.split('.')) {
    value = (value as Record<string, unknown>)[part];
  }
  const text = typeof value === 'string' ? value : key;
  if (!params) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export { currencyLabel, currencySymbol, formatCurrency, formatDate, formatNumber, upper, weekdayInitials } from './format';
export { currentLocale, languageNames, languages, setLanguage, useLanguage, type Language } from './language';
