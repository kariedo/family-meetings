import { createCookieSessionStorage } from '@remix-run/cloudflare'
import type { Env } from '~/types/Env'

/**
 * Creates session storage with secure configuration.
 *
 * CRITICAL SECURITY REQUIREMENT:
 * - SESSION_SECRET environment variable MUST be set
 * - Application will fail to start if not configured
 * - This prevents session cookie forgery attacks
 *
 * Why this is critical:
 * - The secret is used to sign session cookies
 * - Without a secure secret, attackers can forge cookies and impersonate users
 * - Hardcoded secrets are visible in source code and must never be used
 *
 * Setup:
 * Add SESSION_SECRET to wrangler.toml or .env file, then deploy with:
 * echo "<your-secret>" | wrangler secret put SESSION_SECRET
 */
export function createSessionStorage(env?: Env) {
	// CRITICAL: Require SESSION_SECRET to be configured
	// No fallback allowed - fail fast if not set
	if (!env?.SESSION_SECRET) {
		throw new Error(
			'CRITICAL SECURITY ERROR: SESSION_SECRET environment variable is required. ' +
				'Generate a secure secret with: openssl rand -base64 32\n' +
				'Then set it with: echo "<secret>" | wrangler secret put SESSION_SECRET'
		)
	}

	return createCookieSessionStorage({
		cookie: {
			name: '__session',
			secrets: [env.SESSION_SECRET],
			sameSite: 'lax',
			httpOnly: true, // Prevents XSS attacks from reading cookie
			secure: true, // Only send over HTTPS
			maxAge: 60 * 60 * 24 * 30, // 30 days - username persists between browser sessions
		},
	})
}

// Re-export session functions for backwards compatibility with existing code
// These are convenience exports that use the session storage created above
// Note: These should be migrated to use createSessionStorage(env) directly
export function getSession(cookieHeader: string | null, env: Env) {
	const storage = createSessionStorage(env)
	return storage.getSession(cookieHeader)
}

export function commitSession(
	session: Awaited<ReturnType<typeof getSession>>,
	env: Env
) {
	const storage = createSessionStorage(env)
	return storage.commitSession(session)
}
