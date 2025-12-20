import type beCommon from './be/common'
import type beComponents from './be/components'
import type beErrors from './be/errors'
import type beRoutes from './be/routes'

// Infer types from Belarusian (reference language)
export type CommonTranslations = typeof beCommon
export type RouteTranslations = typeof beRoutes
export type ErrorTranslations = typeof beErrors
export type ComponentTranslations = typeof beComponents

// Supported languages
export type SupportedLanguage = 'be' | 'en' | 'uk' | 'pl'
export const supportedLanguages: SupportedLanguage[] = ['be', 'en', 'uk', 'pl']

// Full translation structure
export interface TranslationResources {
	common: CommonTranslations
	routes: RouteTranslations
	errors: ErrorTranslations
	components: ComponentTranslations
}
