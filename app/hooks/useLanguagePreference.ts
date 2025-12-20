import type { SupportedLanguage } from '~/locales/types'
import { createGlobalPersistedStateNoInit } from './globalPersistedState'

// Language preference hook using the no-init variant to prevent auto-persistence
// This allows us to distinguish between "no preference set" (use DEFAULT_LANGUAGE)
// and "user explicitly chose a language" (saved in localStorage)
// Default language will be determined by LanguageProvider based on DEFAULT_LANGUAGE env var
export const useLanguagePreference =
	createGlobalPersistedStateNoInit<SupportedLanguage>(
		'app-language',
		'en' // Fallback default, only used if DEFAULT_LANGUAGE is not set
	)
