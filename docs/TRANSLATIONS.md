# Translation Guide

This document provides comprehensive guidance on managing translations in the Family Meetings application.

## Overview

The application uses **i18next** and **react-i18next** for internationalization (i18n). Translations are organized into separate TypeScript files by language and namespace for maintainability and type safety.

## Supported Languages

Currently supported languages:

- **Belarusian (be)** - Беларуская
- **English (en)** - English
- **Ukrainian (uk)** - Українська _(placeholder, needs translation)_
- **Polish (pl)** - Polski _(placeholder, needs translation)_

## Project Structure

```
app/
├── locales/
│   ├── be/                 # Belarusian translations
│   │   ├── common.ts       # Common actions, labels
│   │   ├── routes.ts       # Page titles, descriptions
│   │   ├── errors.ts       # Error messages
│   │   └── components.ts   # Component-specific text
│   ├── en/                 # English translations (same structure)
│   ├── uk/                 # Ukrainian translations (placeholder)
│   ├── pl/                 # Polish translations (placeholder)
│   ├── types.ts            # TypeScript type definitions
│   └── metadata.ts         # Language metadata (names, flags)
├── i18n/
│   └── index.ts            # i18next configuration
├── components/
│   └── LanguageProvider.tsx   # Language initialization
│   └── LanguageSelector.tsx   # UI for switching languages
└── hooks/
    └── useLanguagePreference.ts # Persisted language state
```

## Translation Namespaces

Translations are organized into 4 namespaces:

### 1. **common** - Common UI elements

- Actions: join, change, copy, close, dismiss, etc.
- Labels: camera, mic, speakers, name

### 2. **routes** - Page-specific content

- Page titles and descriptions
- Room join messages
- Username prompts

### 3. **errors** - Error messages

- Connection errors (timeout, auth, network)
- Permission errors (mic/camera denied)
- Device errors (NotAllowedError, NotFoundError, etc.)

### 4. **components** - Component-specific text

- Controls (mute, unmute, camera on/off)
- Settings (blur, noise suppression)
- Dialogs (bug report, invite AI)
- User actions (joined, left)

## Using Translations in Code

### Basic Usage

```typescript
import { useTranslation } from 'react-i18next'

function MyComponent() {
  const { t } = useTranslation('common') // Specify namespace

  return (
    <button>{t('actions.join')}</button>
  )
}
```

### Multiple Namespaces

```typescript
function MyComponent() {
  const { t } = useTranslation(['common', 'errors'])

  return (
    <>
      <button>{t('common:actions.join')}</button>
      <p>{t('errors:connection.timeout')}</p>
    </>
  )
}
```

### Interpolation

```typescript
// In translation file:
export default {
  greeting: 'Hello, {{name}}!',
} as const

// In component:
const { t } = useTranslation('common')
return <p>{t('greeting', { name: 'Alice' })}</p>
// Output: "Hello, Alice!"
```

### Pluralization

```typescript
// In translation file:
export default {
  items_one: '{{count}} item',
  items_other: '{{count}} items',
} as const

// In component:
const { t } = useTranslation('common')
return <p>{t('items', { count: 5 })}</p>
// Output: "5 items"
```

### Accessing from Different Namespace

```typescript
// Use the namespace prefix
const { t } = useTranslation('components')
return <p>{t('common:actions.dismiss', { ns: 'common' })}</p>
```

## Configuration

### Environment Variables

The default language is configured via the `DEFAULT_LANGUAGE` environment variable:

**Local Development** (`.env`):

```bash
DEFAULT_LANGUAGE=be
```

**Production** (`wrangler.toml`):

```toml
[vars]
DEFAULT_LANGUAGE = "en"
```

**Supported values**: `be`, `en`, `uk`, `pl`

### Language Selector Behavior

- **If DEFAULT_LANGUAGE is "en"**: Language selector is hidden
- **If DEFAULT_LANGUAGE is other (e.g., "be")**: Shows `DEFAULT_LANGUAGE | EN` selector
  - Example: When `DEFAULT_LANGUAGE=be`, shows "BE | EN"

### User Preference

User language preference is stored in `localStorage` under the key `app-language`. This overrides the default language set by `DEFAULT_LANGUAGE`.

## Adding a New Language

### Option 1: Using the Scaffold Script (Recommended)

```bash
npm run create-lang <language-code>
```

Example:

```bash
npm run create-lang ru
```

This will:

1. Create `app/locales/ru/` directory
2. Copy all 4 translation files from Belarusian template
3. Add TODO comments for translation
4. Print instructions for manual steps

### Option 2: Manual Setup

1. **Create language directory**:

   ```bash
   mkdir app/locales/ru
   ```

2. **Copy template files**:

   ```bash
   cp app/locales/be/*.ts app/locales/ru/
   ```

3. **Update `app/locales/types.ts`**:

   ```typescript
   export type SupportedLanguage = 'be' | 'en' | 'uk' | 'pl' | 'ru'
   export const supportedLanguages: SupportedLanguage[] = [
   	'be',
   	'en',
   	'uk',
   	'pl',
   	'ru',
   ]
   ```

4. **Update `app/locales/metadata.ts`**:

   ```typescript
   export const languageMetadata: Record<string, LanguageMetadata> = {
   	// ... existing languages
   	ru: {
   		code: 'ru',
   		name: 'Russian',
   		nativeName: 'Русский',
   	},
   }
   ```

5. **Update `app/i18n/index.ts`**:

   ```typescript
   import ruCommon from '~/locales/ru/common'
   import ruRoutes from '~/locales/ru/routes'
   import ruErrors from '~/locales/ru/errors'
   import ruComponents from '~/locales/ru/components'

   const resources = {
   	// ... existing languages
   	ru: {
   		common: ruCommon,
   		routes: ruRoutes,
   		errors: ruErrors,
   		components: ruComponents,
   	},
   }
   ```

6. **Translate all strings** in:

   - `app/locales/ru/common.ts`
   - `app/locales/ru/routes.ts`
   - `app/locales/ru/errors.ts`
   - `app/locales/ru/components.ts`

7. **Validate translations**:
   ```bash
   npm run validate-translations
   ```

## Translation Best Practices

### 1. Keep Keys Semantic

Use descriptive keys that indicate purpose, not literal translation:

```typescript
// Good
join: 'Далучыцца'

// Bad
daluczytstsa: 'Далучыцца'
```

### 2. Maintain Consistent Structure

All languages should have identical key structure:

```typescript
// app/locales/be/common.ts
export default {
	actions: {
		join: 'Далучыцца',
		leave: 'Пакінуць',
	},
} as const

// app/locales/en/common.ts
export default {
	actions: {
		join: 'Join',
		leave: 'Leave',
	},
} as const
```

### 3. Use `as const` for Type Safety

Always end translation objects with `as const`:

```typescript
export default {
	// ... translations
} as const
```

### 4. Group Related Translations

Organize translations by feature or component:

```typescript
export default {
	controls: {
		mic: {
			/* ... */
		},
		camera: {
			/* ... */
		},
	},
	settings: {
		blur: {
			/* ... */
		},
	},
} as const
```

### 5. Context for Translators

Add comments for ambiguous terms:

```typescript
export default {
	// "Calls" refers to the Cloudflare Calls service, not phone calls
	calls: 'Calls',
} as const
```

### 6. Handle Pluralization

Use the `_one` and `_other` suffix pattern:

```typescript
export default {
	participants_one: '{{count}} удзельнік',
	participants_other: '{{count}} удзельнікаў',
} as const
```

### 7. Test All Languages

Before committing:

```bash
npm run validate-translations
npm run build
npm run dev
```

## Validation

### Running Validation

```bash
npm run validate-translations
```

The validation script checks:

- All languages have all required files
- Configuration files include all languages
- TODO comments indicating incomplete translations

### Example Output

```
[OK] BE: All files exist
[OK] EN: All files exist
[WARN]  UK: Translation incomplete:
   - common.ts contains TODO comments (needs translation)
   - routes.ts contains TODO comments (needs translation)
   - errors.ts contains TODO comments (needs translation)
   - components.ts contains TODO comments (needs translation)
```

## Troubleshooting

### Translation not showing

1. **Check namespace**: Ensure you're using the correct namespace in `useTranslation()`
2. **Check key path**: Verify the full key path (e.g., `actions.join`, not just `join`)
3. **Check file export**: Ensure translation file uses `export default { ... } as const`
4. **Check import**: Verify the language is imported in `app/i18n/index.ts`

### Language not switching

1. **Clear localStorage**: Delete the `app-language` key
2. **Check environment variable**: Verify `DEFAULT_LANGUAGE` in `.env` or `wrangler.toml`
3. **Rebuild**: Run `npm run build` after changing translations
4. **Check browser console**: Look for i18next errors

### TypeScript errors

1. **Check types.ts**: Ensure language code is in `SupportedLanguage` type
2. **Check structure**: Verify translation structure matches other languages
3. **Check `as const`**: Ensure all translation files end with `as const`

## Testing Translations

### Manual Testing

1. **Change DEFAULT_LANGUAGE**:

   ```bash
   # In .env
   DEFAULT_LANGUAGE=be
   ```

2. **Restart dev server**:

   ```bash
   npm run dev
   ```

3. **Test language selector**: Click to switch between languages

4. **Verify all screens**:
   - Home page
   - Room page
   - Settings dialog
   - Error messages
   - Tooltips and toasts

### Automated Testing

Translation validation is included in the CI pipeline:

```bash
npm run check
```

This runs:

- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run validate-translations` (if added to check script)

## References

- [i18next Documentation](https://www.i18next.com/)
- [react-i18next Documentation](https://react.i18next.com/)
- [ISO 639-1 Language Codes](https://en.wikipedia.org/wiki/List_of_ISO_639-1_codes)

## Questions?

For questions about translations, please:

1. Check this documentation
2. Review existing translation files for examples
3. Open an issue on GitHub with the `translation` label
