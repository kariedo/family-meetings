#!/usr/bin/env tsx
/**
 * Script to validate translation completeness and consistency
 * Usage: npm run validate-translations
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

// @ts-expect-error - import.meta works with tsx runtime despite TypeScript error
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

type TranslationObject = Record<string, any>

const SUPPORTED_LANGUAGES = ['be', 'en', 'uk', 'pl'] as const
const NAMESPACES = ['common', 'routes', 'errors', 'components'] as const
const REFERENCE_LANG = 'en' // Use English as reference

function loadTranslation(lang: string, namespace: string): TranslationObject {
	const filePath = path.join(
		__dirname,
		'..',
		'app',
		'locales',
		lang,
		`${namespace}.ts`
	)

	if (!fs.existsSync(filePath)) {
		return {}
	}

	try {
		// Read file content
		const content = fs.readFileSync(filePath, 'utf-8')

		// Extract the exported object (basic parser, works for our structure)
		const match = content.match(/export default \{([\s\S]*)\} as const/)
		if (!match) {
			console.error(`Could not parse ${filePath}`)
			return {}
		}

		// This is a simplified validation - we don't need to evaluate the object,
		// just check that the file exists and has content
		return { _exists: true }
	} catch (error) {
		console.error(`Error reading ${filePath}: ${error}`)
		return {}
	}
}

function getKeysRecursive(obj: any, prefix = ''): string[] {
	if (typeof obj !== 'object' || obj === null) {
		return [prefix]
	}

	const keys: string[] = []
	for (const [key, value] of Object.entries(obj)) {
		const fullKey = prefix ? `${prefix}.${key}` : key
		if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
			keys.push(...getKeysRecursive(value, fullKey))
		} else {
			keys.push(fullKey)
		}
	}
	return keys
}

function validateLanguage(
	lang: string,
	referenceKeys: Map<string, string[]>
): {
	missing: Record<string, string[]>
	ok: boolean
} {
	const missing: Record<string, string[]> = {}
	let hasIssues = false

	for (const namespace of NAMESPACES) {
		const refKeys = referenceKeys.get(namespace) || []
		const translation = loadTranslation(lang, namespace)

		if (!translation._exists) {
			missing[namespace] = ['File does not exist or could not be parsed']
			hasIssues = true
			continue
		}

		// For now, just check if file exists
		// A more sophisticated check would parse and compare keys
		// but that requires evaluating TypeScript, which is complex
	}

	return { missing, ok: !hasIssues }
}

function checkFileExists(lang: string, namespace: string): boolean {
	const filePath = path.join(
		__dirname,
		'..',
		'app',
		'locales',
		lang,
		`${namespace}.ts`
	)
	return fs.existsSync(filePath)
}

function checkTodoComments(lang: string): string[] {
	const todos: string[] = []
	const langDir = path.join(__dirname, '..', 'app', 'locales', lang)

	if (!fs.existsSync(langDir)) {
		return ['Language directory does not exist']
	}

	for (const namespace of NAMESPACES) {
		const filePath = path.join(langDir, `${namespace}.ts`)
		if (!fs.existsSync(filePath)) {
			todos.push(`Missing file: ${namespace}.ts`)
			continue
		}

		const content = fs.readFileSync(filePath, 'utf-8')
		if (content.includes('// TODO:')) {
			todos.push(`${namespace}.ts contains TODO comments (needs translation)`)
		}
	}

	return todos
}

function main() {
	console.log('Validating translations...\n')

	// Check that all languages have all namespace files
	let allOk = true
	const results: Record<string, { exists: boolean; todos: string[] }> = {}

	for (const lang of SUPPORTED_LANGUAGES) {
		const missingFiles: string[] = []
		for (const namespace of NAMESPACES) {
			if (!checkFileExists(lang, namespace)) {
				missingFiles.push(`${namespace}.ts`)
			}
		}

		const todos = checkTodoComments(lang)

		results[lang] = {
			exists: missingFiles.length === 0,
			todos,
		}

		if (missingFiles.length > 0) {
			allOk = false
			console.log(`[FAIL] ${lang.toUpperCase()}: Missing files:`)
			missingFiles.forEach((file) => console.log(`   - ${file}`))
		} else if (todos.length > 0) {
			console.log(`[WARN] ${lang.toUpperCase()}: Translation incomplete:`)
			todos.forEach((todo) => console.log(`   - ${todo}`))
		} else {
			console.log(`[OK] ${lang.toUpperCase()}: All files exist`)
		}
		console.log()
	}

	// Check types.ts has all languages
	console.log('Checking configuration files...\n')

	const typesPath = path.join(__dirname, '..', 'app', 'locales', 'types.ts')
	const typesContent = fs.readFileSync(typesPath, 'utf-8')

	for (const lang of SUPPORTED_LANGUAGES) {
		if (!typesContent.includes(`'${lang}'`)) {
			console.log(`[FAIL] types.ts: Missing '${lang}' in SupportedLanguage type`)
			allOk = false
		}
	}

	// Check metadata.ts has all languages
	const metadataPath = path.join(
		__dirname,
		'..',
		'app',
		'locales',
		'metadata.ts'
	)
	const metadataContent = fs.readFileSync(metadataPath, 'utf-8')

	for (const lang of SUPPORTED_LANGUAGES) {
		if (!metadataContent.includes(`${lang}:`)) {
			console.log(`[FAIL] metadata.ts: Missing '${lang}' in languageMetadata`)
			allOk = false
		}
	}

	// Check i18n/index.ts has all languages
	const i18nPath = path.join(__dirname, '..', 'app', 'i18n', 'index.ts')
	const i18nContent = fs.readFileSync(i18nPath, 'utf-8')

	for (const lang of SUPPORTED_LANGUAGES) {
		if (!i18nContent.includes(`${lang}:`)) {
			console.log(`[FAIL] i18n/index.ts: Missing '${lang}' in resources`)
			allOk = false
		}
	}

	console.log()

	if (allOk) {
		console.log('[SUCCESS] All validation checks passed!')
		process.exit(0)
	} else {
		console.log('[FAIL] Validation failed. Please fix the issues above.')
		process.exit(1)
	}
}

main()
