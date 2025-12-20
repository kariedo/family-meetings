import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'

// Import translation modules
import beCommon from '~/locales/be/common'
import beComponents from '~/locales/be/components'
import beErrors from '~/locales/be/errors'
import beRoutes from '~/locales/be/routes'

import enCommon from '~/locales/en/common'
import enComponents from '~/locales/en/components'
import enErrors from '~/locales/en/errors'
import enRoutes from '~/locales/en/routes'

import ukCommon from '~/locales/uk/common'
import ukComponents from '~/locales/uk/components'
import ukErrors from '~/locales/uk/errors'
import ukRoutes from '~/locales/uk/routes'

import plCommon from '~/locales/pl/common'
import plComponents from '~/locales/pl/components'
import plErrors from '~/locales/pl/errors'
import plRoutes from '~/locales/pl/routes'

// Build resources object from imported modules
const resources = {
	be: {
		common: beCommon,
		routes: beRoutes,
		errors: beErrors,
		components: beComponents,
	},
	en: {
		common: enCommon,
		routes: enRoutes,
		errors: enErrors,
		components: enComponents,
	},
	uk: {
		common: ukCommon,
		routes: ukRoutes,
		errors: ukErrors,
		components: ukComponents,
	},
	pl: {
		common: plCommon,
		routes: plRoutes,
		errors: plErrors,
		components: plComponents,
	},
}

// Determine initial language for client-side hydration
// Priority: localStorage > DEFAULT_LANGUAGE from window.ENV > 'en'
function getInitialLanguage(): string {
	if (typeof window === 'undefined') return 'en'

	// Check localStorage first (user's explicit choice)
	const storedLanguage = localStorage.getItem('app-language')
	if (storedLanguage) return storedLanguage

	// Check DEFAULT_LANGUAGE from environment
	const envLang = (window as any).ENV?.DEFAULT_LANGUAGE
	if (envLang) return envLang

	// Fallback to English
	return 'en'
}

// Initialize i18next - NO browser detection
// Default language will be set from localStorage or environment
// LanguageProvider handles reading from env and localStorage
// Only initialize if not already initialized (prevents re-init on client after SSR)
if (!i18next.isInitialized) {
	i18next.use(initReactI18next).init({
		lng: getInitialLanguage(), // Match server-side rendering language
		fallbackLng: 'en',
		debug: false,
		interpolation: {
			escapeValue: false, // React already escapes by default
		},
		resources,
		defaultNS: 'common',
		ns: ['common', 'routes', 'errors', 'components'],
		pluralSeparator: '_',
		contextSeparator: '_',
		nsSeparator: ':',
		keySeparator: '.',
	})
}

export default i18next
export { supportedLanguages } from '~/locales/types'
export type { SupportedLanguage, TranslationResources } from '~/locales/types'
