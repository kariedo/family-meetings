import { useEffect, useState, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { useLanguagePreference } from '~/hooks/useLanguagePreference'
import i18n from '~/i18n'
import type { SupportedLanguage } from '~/locales/types'
import { supportedLanguages } from '~/locales/types'

// Get default language from environment variable
function getDefaultLanguage(): SupportedLanguage {
	// Check window.ENV which is injected by Remix/Cloudflare
	if (typeof window !== 'undefined' && (window as any).ENV?.DEFAULT_LANGUAGE) {
		const envLang = (window as any).ENV.DEFAULT_LANGUAGE
		if (supportedLanguages.includes(envLang)) {
			return envLang
		}
	}
	// Fallback to English
	return 'en'
}

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
	const [language, setLanguage] = useLanguagePreference()
	const [isInitialized, setIsInitialized] = useState(false)

	// Initialize i18n immediately with the stored preference or default
	useEffect(() => {
		const initializeLanguage = async () => {
			// Get the language from localStorage (user's explicit choice)
			const storedLanguage =
				typeof window !== 'undefined'
					? localStorage.getItem('app-language')
					: null

			// Priority: stored user preference > DEFAULT_LANGUAGE env var
			// Note: We do NOT persist the default to localStorage automatically.
			// Only user-initiated changes via LanguageSelector will persist.
			const effectiveLanguage =
				(storedLanguage as SupportedLanguage) || getDefaultLanguage()

			// Change i18n language if needed
			// This handles both: SSR language mismatch and user preference changes
			if (i18n.language !== effectiveLanguage) {
				await i18n.changeLanguage(effectiveLanguage)
			}
			setIsInitialized(true)
		}

		initializeLanguage().catch((error) => {
			console.error('Failed to initialize language:', error)
			setIsInitialized(true) // Still mark as initialized to prevent blocking
		})
	}, [])

	// Update language when preference changes
	useEffect(() => {
		if (isInitialized && i18n.language !== language) {
			i18n.changeLanguage(language).catch((error) => {
				console.error('Failed to change language:', error)
			})
		}
	}, [language, isInitialized])

	// Update document lang attribute dynamically
	useEffect(() => {
		if (typeof window !== 'undefined') {
			document.documentElement.lang = i18n.language
		}
	}, [i18n.language])

	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}
