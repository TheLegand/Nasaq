export type Language = 'ar' | 'en'
export const languageKey = 'nasaq-language'
function readLanguage(): Language {
  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem(languageKey) === 'en') return 'en'
  } catch { /* No storage available. Keep the original default. */ }
  return 'ar'
}
// One language per page lifetime. Switching saves the workspace first and
// reloads the local page so even static labels and Intl formatters agree.
export const language = readLanguage()
export const english = language === 'en'
export const dir = english ? 'ltr' : 'rtl'
export const locale = english ? 'en-US' : 'ar-EG-u-ca-gregory-nu-latn'
export const t = (ar: string, en: string): string => english ? en : ar
