import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { useLanguagePreference } from '~/hooks/useLanguagePreference'
import { languageMetadata } from '~/locales/metadata'
import type { SupportedLanguage } from '~/locales/types'
import { cn } from '~/utils/style'

interface LanguageSelectorProps {
	defaultLanguage?: SupportedLanguage
}

export const LanguageSelector = ({
	defaultLanguage = 'en',
}: LanguageSelectorProps) => {
	const { i18n } = useTranslation()
	const [language, setLanguage] = useLanguagePreference()

	// If default language is English, don't show selector
	if (defaultLanguage === 'en') {
		return null
	}

	// Show DEFAULT_LANGUAGE | EN selector
	const languages: SupportedLanguage[] = [defaultLanguage, 'en']

	const switchLanguage = (lang: SupportedLanguage) => {
		setLanguage(lang)
		i18n.changeLanguage(lang)
	}

	return (
		<div className="fixed top-2 right-2 sm:top-4 sm:right-4 z-50">
			<div className="flex items-center text-sm font-bold">
				{languages.map((lang, index) => (
					<Fragment key={lang}>
						<button
							onClick={() => switchLanguage(lang)}
							className={cn(
								'px-2 py-1 transition-all duration-200',
								'hover:opacity-70 focus:outline-none',
								language === lang
									? 'text-blue-600 dark:text-blue-400' // Active state
									: 'text-gray-600 dark:text-gray-400' // Inactive state
							)}
							aria-label={`Switch to ${languageMetadata[lang].name}`}
							title={languageMetadata[lang].nativeName}
						>
							{lang.toUpperCase()}
						</button>
						{index < languages.length - 1 && (
							<span className="text-gray-400 dark:text-gray-500">|</span>
						)}
					</Fragment>
				))}
			</div>
		</div>
	)
}
