import { createCookieSessionStorage, redirect } from '@remix-run/cloudflare'
import type { Env } from '~/types/Env'

/**
 * Creates site authentication session storage with secure configuration.
 *
 * CRITICAL SECURITY REQUIREMENT:
 * - SITE_AUTH_SECRET environment variable MUST be set when SITE_PASSWORD is configured
 * - Application will fail authentication if not configured properly
 * - This prevents authentication cookie forgery attacks
 *
 * Why this is critical:
 * - The secret is used to sign site authentication cookies
 * - Without a secure secret, attackers can forge __site_access cookies
 * - This would bypass the site password protection entirely
 * - Hardcoded secrets are visible in source code and must never be used
 *
 * Setup:
 * Add SITE_AUTH_SECRET to wrangler.toml or .env file, then deploy with:
 * echo "<your-secret>" | wrangler secret put SITE_AUTH_SECRET
 */
function createSiteAuthStorage(env: Env) {
	// CRITICAL: Require SITE_AUTH_SECRET when site password is configured
	if (!env.SITE_AUTH_SECRET) {
		throw new Error(
			'CRITICAL SECURITY ERROR: SITE_AUTH_SECRET environment variable is required when SITE_PASSWORD is configured. ' +
				'Generate a secure secret with: openssl rand -base64 32\n' +
				'Then set it with: echo "<secret>" | wrangler secret put SITE_AUTH_SECRET'
		)
	}

	return createCookieSessionStorage({
		cookie: {
			name: '__site_access',
			httpOnly: true, // Prevents XSS attacks from reading cookie
			secure: true, // Only send over HTTPS
			sameSite: 'lax', // CSRF protection
			maxAge: 60 * 60 * 24 * 7, // 7 days
			secrets: [env.SITE_AUTH_SECRET],
		},
	})
}

export async function getSiteAccessSession(request: Request, env: Env) {
	const storage = createSiteAuthStorage(env)
	return storage.getSession(request.headers.get('Cookie'))
}

export async function isSiteAuthenticated(
	request: Request,
	env: Env
): Promise<boolean> {
	// If no site password is configured, authentication is not required
	if (!env.SITE_PASSWORD) {
		return true
	}

	const session = await getSiteAccessSession(request, env)
	const authenticated = session.get('authenticated')
	const timestamp = session.get('timestamp')

	// Check if authenticated and session is not too old (7 days)
	if (authenticated && timestamp) {
		const age = Date.now() - timestamp
		const maxAge = 1000 * 60 * 60 * 24 * 7 // 7 days in milliseconds
		return age < maxAge
	}

	return false
}

/**
 * Creates an authenticated site access session after password verification.
 *
 * IMPORTANT: This function does NOT verify the password - that must be done
 * by the caller using verifyPassword() with constant-time comparison.
 * This function only handles session creation after successful verification.
 *
 * Why password check is removed:
 * - Password verification should use constant-time comparison (verifyPassword())
 * - This is already done in site-login.tsx action before calling this function
 * - Redundant password checks can introduce timing attack vulnerabilities
 * - Clear separation of concerns: verification vs session management
 *
 * @param request - The incoming request
 * @param env - Environment variables (requires SITE_AUTH_SECRET)
 * @param redirectTo - URL to redirect to after authentication
 */
export async function authenticateSite(
	request: Request,
	env: Env,
	redirectTo: string = '/'
): Promise<Response> {
	if (!env.SITE_PASSWORD) {
		// If no password configured, just redirect
		return redirect(redirectTo)
	}

	// Create authenticated session
	const storage = createSiteAuthStorage(env)
	const session = await storage.getSession(request.headers.get('Cookie'))
	session.set('authenticated', true)
	session.set('timestamp', Date.now())

	// Redirect to the originally requested URL
	return redirect(redirectTo, {
		headers: {
			'Set-Cookie': await storage.commitSession(session),
		},
	})
}

export async function clearSiteAccess(
	request: Request,
	env: Env
): Promise<Response> {
	const storage = createSiteAuthStorage(env)
	const session = await storage.getSession(request.headers.get('Cookie'))
	return redirect('/site-login', {
		headers: {
			'Set-Cookie': await storage.destroySession(session),
		},
	})
}

export function getSiteAuthHeaders(sessionCookie: string): HeadersInit {
	return {
		'Set-Cookie': sessionCookie,
	}
}
