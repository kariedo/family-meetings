#!/usr/bin/env tsx
/**
 * Script to scaffold translation files for a new language
 * Usage: npm run create-lang <language-code>
 * Example: npm run create-lang ru
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

// @ts-expect-error - import.meta works with tsx runtime despite TypeScript error
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const SUPPORTED_LANGUAGES = ['be', 'en', 'uk', 'pl'] as const
const TEMPLATE_LANG = 'be' // Use Belarusian as template (most complete)

function main() {
	const langCode = process.argv[2]

	if (!langCode) {
		console.error('Error: Language code is required')
		console.log('Usage: npm run create-lang <language-code>')
		console.log('Example: npm run create-lang ru')
		process.exit(1)
	}

	if (langCode.length !== 2) {
		console.error('Error: Language code must be 2 characters (ISO 639-1)')
		process.exit(1)
	}

	if (SUPPORTED_LANGUAGES.includes(langCode as any)) {
		console.error(`Error: Language "${langCode}" already exists`)
		console.log(`Existing languages: ${SUPPORTED_LANGUAGES.join(', ')}`)
		process.exit(1)
	}

	const localesDir = path.join(__dirname, '..', 'app', 'locales')
	const templateDir = path.join(localesDir, TEMPLATE_LANG)
	const targetDir = path.join(localesDir, langCode)

	// Check if target directory already exists
	if (fs.existsSync(targetDir)) {
		console.error(`Error: Directory already exists: ${targetDir}`)
		process.exit(1)
	}

	// Create target directory
	fs.mkdirSync(targetDir, { recursive: true })
	console.log(`Created directory: ${targetDir}`)

	// Copy template files
	const files = ['common.ts', 'routes.ts', 'errors.ts', 'components.ts']

	for (const file of files) {
		const templatePath = path.join(templateDir, file)
		const targetPath = path.join(targetDir, file)

		if (!fs.existsSync(templatePath)) {
			console.error(`Error: Template file not found: ${templatePath}`)
			process.exit(1)
		}

		// Read template content
		let content = fs.readFileSync(templatePath, 'utf-8')

		// Add TODO header
		const todoHeader = `// TODO: Translate this file to ${langCode.toUpperCase()}\n// This is a copy of the ${TEMPLATE_LANG.toUpperCase()} translation.\n// Please replace all strings with ${langCode.toUpperCase()} translations.\n\n`
		content = todoHeader + content

		// Write to target
		fs.writeFileSync(targetPath, content, 'utf-8')
		console.log(`Created: ${targetPath}`)
	}

	console.log('\n[SUCCESS] Language scaffold created successfully!')
	console.log('\nNext steps:')
	console.log(
		`1. Update app/locales/types.ts to include '${langCode}' in SupportedLanguage`
	)
	console.log(
		`2. Update app/locales/metadata.ts to add metadata for '${langCode}'`
	)
	console.log(
		`3. Update app/i18n/index.ts to import and register '${langCode}' translations`
	)
	console.log(`4. Translate all strings in app/locales/${langCode}/*.ts`)
	console.log(`5. Run validation: npm run validate-translations`)
	console.log(`\nManual changes required:`)
	console.log(
		`- app/locales/types.ts: Add '${langCode}' to SupportedLanguage type`
	)
	console.log(
		`- app/locales/metadata.ts: Add language metadata with name, nativeName, and flag`
	)
	console.log(`- app/i18n/index.ts: Import and add to resources object`)
}

main()
