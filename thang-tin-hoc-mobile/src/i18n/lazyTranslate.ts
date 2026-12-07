export type AppLanguage = 'vi' | 'en';

export const DEFAULT_LANGUAGE: AppLanguage = 'vi';
export const SUPPORTED_LANGUAGES = ['vi', 'en'] as const;
export const LANG_STORAGE_KEY = 'dewskill_lang';
export const MOBILE_LANG_STORAGE_KEY = '@dewskill_lang';

type TranslateModule = {
  translateText: (raw: string, lang?: AppLanguage) => string;
  translateInterpolatedParts: (parts: unknown[], lang?: AppLanguage) => unknown[];
};

let cachedTranslateModule: TranslateModule | null = null;

function getTranslateModule(): TranslateModule {
  if (!cachedTranslateModule) {
    // Lazily evaluate ~781 KB dictionaries and 1,278 regex rules only when English is active.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedTranslateModule = require('../../../shared/i18n/translate.mjs') as TranslateModule;
  }
  return cachedTranslateModule;
}

export function normalizeLanguage(raw: unknown): AppLanguage {
  const code = String(raw || '').trim().toLowerCase();
  return code === 'en' || code.startsWith('en-') || code.startsWith('en_') ? 'en' : DEFAULT_LANGUAGE;
}

export function viOrEn(lang: AppLanguage, vi: string, en?: string): string {
  return lang === 'en' ? (en || vi) : vi;
}

export function translateText(raw: string, lang: AppLanguage = DEFAULT_LANGUAGE): string {
  if (lang !== 'en' || typeof raw !== 'string' || !raw) return raw;
  return getTranslateModule().translateText(raw, lang);
}

export function translateInterpolatedParts(
  parts: unknown[],
  lang: AppLanguage = DEFAULT_LANGUAGE,
): unknown[] {
  if (lang !== 'en' || !Array.isArray(parts) || parts.length === 0) return parts;
  return getTranslateModule().translateInterpolatedParts(parts, lang);
}
