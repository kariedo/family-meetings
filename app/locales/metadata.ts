export interface LanguageMetadata {
	code: string
	name: string
	nativeName: string
	rtl?: boolean
}

export const languageMetadata: Record<string, LanguageMetadata> = {
	be: {
		code: 'be',
		name: 'Belarusian',
		nativeName: 'Беларуская',
	},
	en: {
		code: 'en',
		name: 'English',
		nativeName: 'English',
	},
	uk: {
		code: 'uk',
		name: 'Ukrainian',
		nativeName: 'Українська',
	},
	pl: {
		code: 'pl',
		name: 'Polish',
		nativeName: 'Polski',
	},
}
