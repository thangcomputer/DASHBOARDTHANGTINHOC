import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

export const DEFAULT_LANGUAGE = 'vi';
export const LANG_STORAGE_KEY = 'dewskill_lang';

export function normalizeLanguage(raw) {
  const code = String(raw || '').trim().toLowerCase();
  return code === 'en' || code.startsWith('en-') || code.startsWith('en_') ? 'en' : DEFAULT_LANGUAGE;
}

export function viOrEn(lang, vi, en) {
  return lang === 'en' ? (en || vi) : vi;
}

let cachedTranslateMod = null;
let cachedDomMod = null;
let loadingI18nPromise = null;

export function translateIfLoaded(text, lang = 'vi') {
  if (lang !== 'en' || !text) return text;
  return cachedTranslateMod ? cachedTranslateMod.translateText(text, 'en') : text;
}

function ensureEnglishRuntime() {
  if (cachedTranslateMod && cachedDomMod) {
    return Promise.resolve({ translateMod: cachedTranslateMod, domMod: cachedDomMod });
  }
  if (!loadingI18nPromise) {
    loadingI18nPromise = Promise.all([
      import('../../../shared/i18n/translate.mjs'),
      import('../i18n/domAutoTranslator'),
    ]).then(([translateMod, domMod]) => {
      cachedTranslateMod = translateMod;
      cachedDomMod = domMod;
      return { translateMod, domMod };
    }).finally(() => {
      loadingI18nPromise = null;
    });
  }
  return loadingI18nPromise;
}

const LanguageContext = createContext({
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (vi) => vi,
  tr: (text) => text,
  isEnglish: false,
});

function readStoredLanguage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_LANGUAGE;
    return normalizeLanguage(window.localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readStoredLanguage);
  const [i18nReadyTick, setI18nReadyTick] = useState(() => (cachedTranslateMod ? 1 : 0));
  const langRef = useRef(language);
  const translatorRef = useRef(null);

  langRef.current = language;

  const setLanguage = useCallback((next) => {
    const normalized = normalizeLanguage(next);
    setLanguageState(normalized);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LANG_STORAGE_KEY, normalized);
      }
    } catch {
      // ignore storage quota / private mode failures
    }
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = normalized;
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(langRef.current === 'vi' ? 'en' : 'vi');
  }, [setLanguage]);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = language;
    }
  }, [language]);

  useEffect(() => {
    if (language !== 'en') return undefined;
    let cancelled = false;
    ensureEnglishRuntime().then(({ domMod }) => {
      if (cancelled) return;
      if (!translatorRef.current) {
        translatorRef.current = domMod.startDomAutoTranslation(() => langRef.current);
      } else {
        translatorRef.current.applyNow?.();
      }
      setI18nReadyTick((v) => v + 1);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [language]);

  useEffect(() => () => {
    translatorRef.current?.destroy?.();
    translatorRef.current = null;
  }, []);

  useLayoutEffect(() => {
    translatorRef.current?.applyNow?.();
  }, [language]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onStorage = (event) => {
      if (event.key === LANG_STORAGE_KEY) {
        setLanguageState(normalizeLanguage(event.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const t = useCallback(
    (vi, en) => {
      if (en !== undefined) return viOrEn(language, vi, en);
      if (language !== 'en') return vi;
      return cachedTranslateMod ? cachedTranslateMod.translateText(vi, 'en') : vi;
    },
    // i18nReadyTick triggers re-memoization once lazy translate module resolves
    [language, i18nReadyTick]
  );

  const tr = useCallback(
    (text) => {
      if (language !== 'en') return text;
      return cachedTranslateMod ? cachedTranslateMod.translateText(text, 'en') : text;
    },
    [language, i18nReadyTick]
  );

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t,
      tr,
      isEnglish: language === 'en',
    }),
    [language, setLanguage, toggleLanguage, t, tr]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
